import { NextRequest } from "next/server";
import { generateObject } from "ai";
import { z } from "zod";
import {
  CEFR_LEVELS,
  CefrLevel,
  PlacementSubmitRequest,
  type PlacementSubmitResponse,
} from "@ailt/shared";
import { LIGHT_MODEL, cachedSystemMessage } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

// -----------------------------------------------------------------------------
// Placement scoring — deterministic on the server.
//
// The previous version handed the raw answer list to an AI model with NO
// correct-answer key and asked it to infer a CEFR level from patterns. That
// let random clicks land on B1+ because the AI had nothing to grade against.
//
// Now the server:
//   1. Loads every question referenced in the user's answers.
//   2. Compares the user's pick to `correct_answer` per question.
//   3. Groups accuracy per CEFR band.
//   4. Walks bands A1 → C1; the highest band the user "passes"
//      (>= THRESHOLD_PCT correct in that band) is the placement.
//   5. Also applies a random-click floor: if overall accuracy is at chance
//      (~25% for 4-choice), we cap the level at A1 regardless of band pattern
//      and mark low confidence.
//   6. AI is only called to write a natural-language *rationale* — it never
//      picks the level.
// -----------------------------------------------------------------------------

const BAND_ORDER: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1"];
const THRESHOLD_PCT = 0.6;       // must get >=60% of a band to pass it
const RANDOM_CHANCE = 0.25;      // 4-choice baseline
const RANDOM_MARGIN = 0.1;       // grace band around chance level

const RationaleSchema = z.object({
  rationale: z.string().max(280),
});

const SYSTEM = `You write a single-sentence rationale (≤ 280 chars) explaining a CEFR placement result. The user provides their preferred UI language — write the rationale in THAT language (Turkish for 'tr', English for 'en', Spanish for 'es'). Be warm, honest, specific. Do NOT re-decide the level — it is already fixed.`;

type QuestionRow = {
  id: string;
  correct_answer: string;
  difficulty: CefrLevel;
};

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const parsed = PlacementSubmitRequest.safeParse(await req.json());
  if (!parsed.success) {
    return Response.json({ error: "bad_request", details: parsed.error.format() }, { status: 400 });
  }
  if (parsed.data.userId !== user.id) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const { language, answers, userId } = parsed.data;

  if (!answers?.length) {
    return Response.json({ error: "no_answers" }, { status: 400 });
  }

  // Look up the user's native/UI language so the rationale prose matches
  // what they see in the app. Default to English on any lookup miss.
  const { data: profileRow } = await supabaseAdmin()
    .from("profiles")
    .select("native_language")
    .eq("id", user.id)
    .maybeSingle();
  const uiLanguage: "tr" | "en" | "es" =
    (profileRow?.native_language as "tr" | "en" | "es" | null) ?? "en";

  // Load the correct-answer + band for every answered question.
  const questionIds = answers.map((a) => a.questionId);
  const { data: questions, error: qErr } = await supabaseAdmin()
    .from("placement_questions")
    .select("id, correct_answer, difficulty")
    .in("id", questionIds);

  if (qErr) {
    return Response.json(
      { error: "questions_lookup_failed", detail: qErr.message },
      { status: 500 }
    );
  }
  const byId = new Map<string, QuestionRow>();
  for (const q of (questions ?? []) as QuestionRow[]) byId.set(q.id, q);

  // Compute per-band accuracy + overall accuracy.
  const bandStats: Record<CefrLevel, { total: number; correct: number }> = {
    A1: { total: 0, correct: 0 },
    A2: { total: 0, correct: 0 },
    B1: { total: 0, correct: 0 },
    B2: { total: 0, correct: 0 },
    C1: { total: 0, correct: 0 },
    C2: { total: 0, correct: 0 },
  };
  let totalAnswered = 0;
  let totalCorrect = 0;
  let fastClicks = 0; // <1500ms usually means "salladım"

  for (const a of answers) {
    const q = byId.get(a.questionId);
    if (!q) continue;
    if (!(q.difficulty in bandStats)) continue;
    const stats = bandStats[q.difficulty];
    stats.total += 1;
    totalAnswered += 1;
    const correct = normalise(a.answer) === normalise(q.correct_answer);
    if (correct) {
      stats.correct += 1;
      totalCorrect += 1;
    }
    if (typeof a.timeMs === "number" && a.timeMs > 0 && a.timeMs < 1500) {
      fastClicks += 1;
    }
  }

  const overallPct = totalAnswered > 0 ? totalCorrect / totalAnswered : 0;
  const fastClickPct = totalAnswered > 0 ? fastClicks / totalAnswered : 0;

  // Level selection: walk bands lowest → highest, take the highest band with
  // enough attempts AND enough correct. A band with zero questions asked is
  // skipped (doesn't block promotion above it — that would penalize sampling
  // gaps).
  let placedLevel: CefrLevel = "A1";
  for (const band of BAND_ORDER) {
    const stats = bandStats[band];
    if (stats.total < 2) continue;                    // not enough signal
    const acc = stats.correct / stats.total;
    if (acc >= THRESHOLD_PCT) {
      placedLevel = band;                              // passed → promote
    } else {
      break;                                            // failed → stop
    }
  }

  // Random-click floor — user clearly guessed most items.
  const guessedRandomly =
    overallPct <= RANDOM_CHANCE + RANDOM_MARGIN || fastClickPct >= 0.7;
  if (guessedRandomly) {
    placedLevel = "A1";
  }

  // Confidence heuristic — how far above chance are they overall, plus a
  // small credit for consistency at the placed band.
  const above = Math.max(0, overallPct - RANDOM_CHANCE);
  const bandAcc = bandStats[placedLevel]?.total
    ? bandStats[placedLevel].correct / Math.max(1, bandStats[placedLevel].total)
    : 0;
  const confidence = Math.max(
    0,
    Math.min(1, above * 1.3 + bandAcc * 0.35)
  );

  // Kick off the AI rationale — grading is done; we only ask for prose.
  let rationale = defaultRationale(placedLevel, bandStats, overallPct, guessedRandomly, uiLanguage);
  try {
    const { object } = await generateObject({
      model: LIGHT_MODEL,
      schema: RationaleSchema,
      messages: [
        cachedSystemMessage(SYSTEM),
        {
          role: "user",
          content: `UI language (write rationale in this): ${uiLanguage}
Target language: ${language}
Placed level: ${placedLevel}
Overall accuracy: ${(overallPct * 100).toFixed(0)}% (${totalCorrect}/${totalAnswered})
Per-band accuracy: ${BAND_ORDER.map(
            (b) => `${b} ${bandStats[b].correct}/${bandStats[b].total}`
          ).join(", ")}
Random-click floor triggered: ${guessedRandomly}
Fast-click ratio: ${(fastClickPct * 100).toFixed(0)}%
Write one warm honest sentence explaining why this level was chosen. Reply in ${uiLanguage}.`,
        },
      ],
    });
    if (object?.rationale?.trim()) rationale = object.rationale.trim();
  } catch (err) {
    console.warn("placement rationale gen failed, using default", err);
  }

  await supabaseAdmin().from("placement_results").insert({
    user_id: userId,
    language,
    level: placedLevel,
    confidence,
    rationale,
    raw_answers: answers,
  });

  await supabaseAdmin()
    .from("user_languages")
    .upsert(
      {
        user_id: userId,
        language,
        accent: defaultAccent(language),
        current_level: placedLevel,
        is_primary: true,
      },
      { onConflict: "user_id,language" }
    );

  const body: PlacementSubmitResponse = {
    result: { level: placedLevel, confidence, rationale },
  };
  // Loose extension: mobile can consume `flags` to show a retake nudge when we
  // detect random clicking. Not part of the strict PlacementSubmitResponse
  // schema so we hand-attach it and cast.
  return Response.json({
    ...body,
    flags: {
      guessed_randomly: guessedRandomly,
      overall_accuracy: Number(overallPct.toFixed(2)),
      fast_click_ratio: Number(fastClickPct.toFixed(2)),
    },
  });
}

function normalise(s: string): string {
  return String(s ?? "").trim().toLowerCase();
}

function defaultRationale(
  level: CefrLevel,
  bandStats: Record<CefrLevel, { total: number; correct: number }>,
  overallPct: number,
  guessedRandomly: boolean,
  uiLanguage: "tr" | "en" | "es" = "en"
): string {
  const pct = Math.round(overallPct * 100);
  const perBand = BAND_ORDER.filter((b) => bandStats[b].total > 0)
    .map((b) => `${b} ${bandStats[b].correct}/${bandStats[b].total}`)
    .join(", ");
  if (uiLanguage === "tr") {
    if (guessedRandomly) {
      return `Cevaplar çoğunlukla rastgele göründü (~%${pct}) — bu yüzden seni A1'den başlatıyoruz. İstediğin zaman testi tekrar alabilirsin.`;
    }
    return `Bandlar bazında doğruluk (${perBand}) sonucunda seviyeni ${level} belirledik. Bu seviyeye kalibre içerikle başlıyoruz.`;
  }
  if (uiLanguage === "es") {
    if (guessedRandomly) {
      return `Las respuestas parecen aleatorias (~${pct}%). Comenzamos en A1; puedes volver a hacer la prueba cuando quieras.`;
    }
    return `Nivel ${level} según la precisión por banda (${perBand}). Iniciamos con contenido calibrado a este nivel.`;
  }
  if (guessedRandomly) {
    return `Answers looked mostly random (~${pct}% overall), so we're starting you at A1. You can retake the placement any time.`;
  }
  return `Placed at ${level} based on per-band accuracy (${perBand}). We'll start you with content calibrated to this level.`;
}

function defaultAccent(language: string) {
  switch (language) {
    case "en":
      return "en-US";
    case "es":
      return "es-ES";
    case "de":
      return "de-DE";
    default:
      return "en-US";
  }
}
