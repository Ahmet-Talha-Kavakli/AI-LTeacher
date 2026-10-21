// =============================================================================
// One-off seed script — İlk içerik: 5 Sokak Dili ünitesi + 1 Akademi A1 ünitesi.
//
// Bu script Opus 4.7 ile ünite draft'ları üretir ve Supabase'e insert eder.
// Her ünite için: unit row + 1 variant row + 8 quiz question + 3-4 practice item.
//
// Draft'lar `content-drafts/*.json` dosyalarına da yazılır (audit trail).
// Idempotent değil — aynı order_index'te ünite varsa unique violation atar.
// Yeniden çalıştırmadan önce ilgili scenario_pack / cefr_level altındaki
// units'i truncate et.
//
// Çalıştır:
//   pnpm --filter web tsx scripts/seed-initial-units.ts
//
// Cost tahmini: 6 ünite × ~$0.40 = ~$2.50 tek seferlik (Opus 4.7, ~4500 output token/ünite).
// =============================================================================

import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { generateObject } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// -----------------------------------------------------------------------------
// Configuration
// -----------------------------------------------------------------------------

const MODEL = anthropic("claude-opus-4-7");
const DRAFT_DIR = join(process.cwd(), "content-drafts");

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// -----------------------------------------------------------------------------
// Ünite spec'leri — bu batch'te üretilecek
// -----------------------------------------------------------------------------

type UnitSpec = {
  code: string; // dosya adı için
  parent_type: "scenario_pack" | "cefr_level";
  parent_code: string; // scenario_packs.code veya cefr_levels.code
  concept_topic: string; // "small_talk", "greetings" gibi
  concept_topic_desc: string; // insan-okunabilir açıklama
  order_index: number;
  variant_type: "sprint" | "standard" | "mastery";
  cefr_target: "A1" | "A2" | "B1" | "B2" | "C1"; // AI'ın yakalayacağı zorluk
  sources: Array<{ name: string; url?: string }>;
};

// ===========================================================================
// Batch H — level fill-ins: A2 grow (7-10), B1 grow (7-10), B2 retry
// (present_perfect_continuous that hit Zod drift). All specs locked to 3
// sections to keep Opus inside schema.
// ===========================================================================

const UNITS_TO_SEED: UnitSpec[] = [
  // --- A2 continuation (7-10) ---
  {
    code: "akademi_a2_07_prepositions_time",
    parent_type: "cefr_level",
    parent_code: "A2",
    concept_topic: "prepositions_of_time_in_on_at",
    concept_topic_desc:
      "Prepositions of time: in, on, at. Exactly 3 sections: (1) 'at' for clock times + fixed expressions (at 8, at night, at Christmas), (2) 'on' for days + dates (on Monday, on 5 March, on the weekend AmE / at the weekend BrE), (3) 'in' for months, seasons, years, longer periods (in July, in summer, in 2024, in the morning). Every quiz choice MUST be a real non-empty string.",
    order_index: 7,
    variant_type: "standard",
    cefr_target: "A2",
    sources: [
      { name: "Murphy — Essential Grammar in Use, Units 100-104" },
    ],
  },
  {
    code: "akademi_a2_08_articles",
    parent_type: "cefr_level",
    parent_code: "A2",
    concept_topic: "articles_a_an_the",
    concept_topic_desc:
      "Articles: a/an/the/zero article. Exactly 3 sections: (1) 'a/an' for first mention + jobs/general count nouns (a doctor, an idea), (2) 'the' for second mention + specific + unique things (the sun, the door), (3) zero article for plural/uncountable in general (I love music; Cats are curious). Every quiz choice MUST be a real non-empty string.",
    order_index: 8,
    variant_type: "standard",
    cefr_target: "A2",
    sources: [
      { name: "Murphy — Essential Grammar in Use, Units 63-68" },
    ],
  },
  {
    code: "akademi_a2_09_adverbs_frequency",
    parent_type: "cefr_level",
    parent_code: "A2",
    concept_topic: "adverbs_of_frequency_and_position",
    concept_topic_desc:
      "Adverbs of frequency + word order. Exactly 3 sections: (1) frequency scale (always > usually > often > sometimes > rarely > never), (2) position: before main verb but after 'be' ('I always work' vs 'I am always tired'), (3) frequency expressions with 'time' (three times a week, every day, once a month). Every quiz choice MUST be a real non-empty string.",
    order_index: 9,
    variant_type: "standard",
    cefr_target: "A2",
    sources: [
      { name: "Murphy — Essential Grammar in Use, Units 92-93" },
    ],
  },
  {
    code: "akademi_a2_10_too_enough",
    parent_type: "cefr_level",
    parent_code: "A2",
    concept_topic: "too_enough_intensifiers",
    concept_topic_desc:
      "'Too' + 'enough' + basic intensifiers (very, quite, really). Exactly 3 sections: (1) 'too + adjective' = more than needed ('too hot', 'too expensive'), (2) 'enough' position (adjective + enough: 'warm enough'; noun + enough: 'enough time'), (3) very / quite / really as intensifiers of degree without judgement. Every quiz choice MUST be a real non-empty string.",
    order_index: 10,
    variant_type: "standard",
    cefr_target: "A2",
    sources: [
      { name: "Murphy — Essential Grammar in Use, Units 96-98" },
    ],
  },

  // --- B1 continuation (7-10) ---
  {
    code: "akademi_b1_07_will_vs_going_to",
    parent_type: "cefr_level",
    parent_code: "B1",
    concept_topic: "will_vs_going_to_future_choice",
    concept_topic_desc:
      "Choosing 'will' vs 'going to' for future. Exactly 3 sections: (1) 'will' for decisions made at the moment of speaking + predictions from thinking ('I'll help you', 'I think it'll rain'), (2) 'going to' for prior plans + predictions from evidence ('I'm going to travel next month', 'Look at those clouds — it's going to rain'), (3) present continuous as third future for fixed arrangements ('I'm meeting Anna tomorrow'). Every quiz choice MUST be a real non-empty string.",
    order_index: 7,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "Murphy — English Grammar in Use, Units 21-23" },
    ],
  },
  {
    code: "akademi_b1_08_gerund_infinitive",
    parent_type: "cefr_level",
    parent_code: "B1",
    concept_topic: "gerund_vs_infinitive_verbs",
    concept_topic_desc:
      "Verbs followed by gerund (-ing) vs infinitive (to + verb). Exactly 3 sections: (1) common gerund-only verbs (enjoy/finish/avoid/mind/suggest), (2) common infinitive-only verbs (want/decide/hope/promise/plan/agree), (3) verbs that take both with a meaning shift (stop/remember/forget/try — 'stop smoking' vs 'stop to smoke'). Every quiz choice MUST be a real non-empty string.",
    order_index: 8,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "Murphy — English Grammar in Use, Units 53-58" },
    ],
  },
  {
    code: "akademi_b1_09_must_have_to",
    parent_type: "cefr_level",
    parent_code: "B1",
    concept_topic: "must_have_to_obligation",
    concept_topic_desc:
      "'Must' + 'have to' + 'should' for obligation and advice. Exactly 3 sections: (1) 'must' — internal/personal obligation ('I must remember to call'), (2) 'have to' — external obligation ('I have to work Saturdays'), (3) negatives — 'don't have to' (no obligation) vs 'must not / mustn't' (prohibition) which are OPPOSITE meanings. Every quiz choice MUST be a real non-empty string.",
    order_index: 9,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "Murphy — English Grammar in Use, Units 31-33" },
    ],
  },
  {
    code: "akademi_b1_10_phrasal_verbs",
    parent_type: "cefr_level",
    parent_code: "B1",
    concept_topic: "phrasal_verbs_high_frequency",
    concept_topic_desc:
      "High-frequency phrasal verbs at B1. Exactly 3 sections: (1) separable vs inseparable phrasal verbs and pronoun position ('turn it off' not 'turn off it', but 'look after him' works), (2) 15 high-frequency verbs organized in themes (get up/wake up/give up/pick up; look after/look for/look forward to), (3) how English learners can spot a phrasal verb in fast speech (usually the particle is stressed). Every quiz choice MUST be a real non-empty string.",
    order_index: 10,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "Murphy — English Grammar in Use, Units 137-145" },
    ],
  },

  // --- B2 retry for the unit that hit Zod schema drift ---
  {
    code: "akademi_b2_03_present_perfect_continuous_v2",
    parent_type: "cefr_level",
    parent_code: "B2",
    concept_topic: "present_perfect_continuous_duration_v2",
    concept_topic_desc:
      "Present perfect continuous (have/has been + verb-ing) for duration. Keep each concept section under 500 characters — do NOT include long paragraphs. Exactly 3 short sections: (1) form only (be + verb-ing + been), (2) meaning contrast with present perfect simple in ONE example pair, (3) stative verbs that resist -ing (know/understand/love) — use present perfect simple instead. Every quiz choice MUST be a real non-empty string.",
    order_index: 3,
    variant_type: "standard",
    cefr_target: "B2",
    sources: [
      { name: "Murphy — English Grammar in Use, Units 9-11" },
    ],
  },
];

// -----------------------------------------------------------------------------
// Output schema — Opus'tan beklediğimiz JSON şekli
// -----------------------------------------------------------------------------

const I18nText = z.object({
  tr: z.string().min(1),
  en: z.string().min(1),
  es: z.string().min(1),
});

const ConceptExample = z.object({
  target: z.string().min(3), // "I'm having a coffee, thanks."
  translation_slot: z.boolean().default(true), // her zaman true çünkü hedef dilde tutulur
  audio_hint: z.string().optional(), // "friendly, casual tone"
});

const ConceptBody = z.object({
  intro: z.string().min(50).max(600), // markdown ok
  sections: z
    .array(
      z.object({
        heading: z.string().min(2).max(80),
        body: z.string().min(30).max(800),
      })
    )
    .min(2)
    .max(4),
  examples: z.array(ConceptExample).min(3).max(6),
});

const QuizChoice = z.object({
  target: z.string().min(1).max(140),
  i18n: I18nText,
});

const QuizQuestion = z.object({
  question_i18n: I18nText,
  choices: z.array(QuizChoice).length(4),
  correct_index: z.number().int().min(0).max(3),
  explanation_i18n: I18nText,
  difficulty: z.enum(["easy", "medium", "hard"]),
});

const DrillPrompt = z.object({
  stem: z.string().min(3),
  expected_response: z.string().min(1),
  hint: z.string().optional(),
});

const DrillPayload = z.object({
  prompts: z.array(DrillPrompt).min(4).max(8),
});

const ConversationRolePayload = z.object({
  scenario: z.string().min(20),
  user_role: z.string().min(3),
  ai_role: z.string().min(3),
  opening_line: z.string().min(3),
  max_duration_seconds: z.number().int().positive().max(1800).default(600),
});

const PracticeItem = z.discriminatedUnion("item_type", [
  z.object({
    item_type: z.literal("drill"),
    payload: DrillPayload,
    required_tier: z.enum(["free", "plus", "pro"]).default("free"),
  }),
  z.object({
    item_type: z.literal("conversation_role"),
    payload: ConversationRolePayload,
    required_tier: z.enum(["free", "plus", "pro"]).default("free"),
  }),
]);

const UnitDraft = z.object({
  title_i18n: I18nText,
  estimated_duration_min: z.number().int().min(5).max(60),
  xp_reward: z.number().int().min(10).max(50),
  concept_body: ConceptBody,
  concept_duration_min: z.number().int().min(3).max(20),
  example_count: z.number().int().min(3).max(6),
  quiz_questions: z.array(QuizQuestion).min(6).max(10),
  practice_items: z.array(PracticeItem).min(1).max(4),
});

type UnitDraft = z.infer<typeof UnitDraft>;

// -----------------------------------------------------------------------------
// Prompts
// -----------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are an expert language curriculum designer for a professional language-teaching app called Suno.

You produce JSON drafts of *units*. Each unit teaches ONE atomic concept (a grammar point, a functional scenario, or a vocabulary set). Your output must be strictly aligned with CEFR level targets and pedagogically sound.

## Track types
- "hedef" (Focus): scenario-based, goal-oriented, high-frequency phrasing. Practical, casual register. Variants: sprint (3-5 min concept + 3 examples).
- "akademi" (Academy): CEFR-structured, school-like. Grammar backbone. Variants: standard (8-12 min concept + 6 examples) or mastery (15 min + nuances).

## CEFR calibration
- A1: present simple, common verbs, daily-life vocab. Vocabulary ~90% from Oxford 3000. NO idioms, NO conditionals, NO complex tenses.
- A2: past simple, going-to future, comparatives, ~2500 word vocabulary. Simple connectors.
- B1: full tense system, first conditional, basic phrasal verbs, opinions.
- B2: 2nd/3rd conditional, passive voice, reported speech, complex noun phrases.
- C1: nuanced modal usage, cleft sentences, register switching, abstract topics.

## Content quality rules
- Examples must sound natural — how a native speaker actually talks in that context. Prefer contractions ("I'm" not "I am") for casual scenarios.
- Avoid textbook stiffness ("I am fine, thank you") in Hedef packs — use "I'm good, thanks" instead.
- Every example should be self-contained and directly reusable by the learner.
- For Hedef "sokak_dili" (street talk): informal peer-level register, US or neutral English, contractions everywhere, real slang OK when common (e.g. "no worries", "sure thing").
- For Akademi A1: warm but slightly more careful register, no slang, cover both formal ("Nice to meet you") and informal ("Hey, I'm Alex") variants explicitly.

## Output shape
Produce a JSON object with EXACT fields matching the schema. Do not add extras. Do not omit fields.

Key fields explained:
- title_i18n: {tr, en, es} — short unit title (max 60 chars each).
- concept_body.intro: 2-4 sentence hook. What will the learner take away?
- concept_body.sections: 2-4 sections. Each has heading + body (markdown allowed, keep it lean).
- concept_body.examples: 3-6 target-language example sentences with contextual notes.
- quiz_questions: 6-10 multiple-choice Q's. Mix: recognition, production, discrimination. Vary correct_index (don't always be 0). Each choice's i18n has Turkish + English + Spanish translation of that choice. Explanation says WHY the correct answer is correct AND what's wrong with the top distractor.
- practice_items: 1-4 items. ALWAYS include one 'drill' with 4-8 prompts (stem = challenge, expected_response = target). If appropriate, add one 'conversation_role' item that describes a role-play scenario for the voice tutor.

## i18n rules
- Turkish (tr): natural, warm. Address user with "sen" (informal), not "siz". Explanations conversational, not overly academic.
- English (en): clear, neutral American English.
- Spanish (es): neutral Latin American Spanish (avoid vosotros).
- For quiz choices: the "target" field is the actual answer in the target language (usually English). The i18n object explains what that choice means in each source language.

## No JSON fences
Do NOT wrap your output in \`\`\`json fences. Output raw JSON only.`;

function buildUserPrompt(spec: UnitSpec): string {
  return `Design a unit with these parameters:

- Track: ${spec.parent_type === "scenario_pack" ? "hedef" : "akademi"}
- Parent: ${spec.parent_code}
- Concept topic: ${spec.concept_topic}
- Concept description: ${spec.concept_topic_desc}
- Variant: ${spec.variant_type}
- Target CEFR: ${spec.cefr_target}
- Order in parent: ${spec.order_index}
- Reference sources: ${spec.sources.map((s) => s.name).join("; ")}

Produce the JSON draft now. Follow the schema exactly. No prose before or after.`;
}

// -----------------------------------------------------------------------------
// Generation
// -----------------------------------------------------------------------------

async function generateUnit(spec: UnitSpec): Promise<UnitDraft> {
  console.log(`  → generating ${spec.code} (${spec.parent_code}, order ${spec.order_index})...`);

  const { object } = await generateObject({
    model: MODEL,
    schema: UnitDraft,
    system: SYSTEM_PROMPT,
    prompt: buildUserPrompt(spec),
    providerOptions: {
      anthropic: {
        // System prompt cache — 90% off subsequent calls in this run
        cacheControl: { type: "ephemeral" },
      },
    },
  });

  return object;
}

// -----------------------------------------------------------------------------
// Insert into Supabase
// -----------------------------------------------------------------------------

async function loadParentIds() {
  const { data: packs, error: e1 } = await supabase
    .from("scenario_packs")
    .select("id, code");
  if (e1) throw e1;
  const { data: levels, error: e2 } = await supabase
    .from("cefr_levels")
    .select("id, code");
  if (e2) throw e2;

  const packById = new Map(packs!.map((p) => [p.code, p.id]));
  const levelById = new Map(levels!.map((l) => [l.code, l.id]));
  return { packById, levelById };
}

async function insertUnit(
  spec: UnitSpec,
  draft: UnitDraft,
  parentId: string
): Promise<void> {
  const { data: unit, error: unitErr } = await supabase
    .from("units")
    .insert({
      parent_type: spec.parent_type,
      parent_id: parentId,
      title_i18n: draft.title_i18n,
      concept_topic: spec.concept_topic,
      concept_topic_desc: spec.concept_topic_desc,
      order_index: spec.order_index,
      estimated_duration_min: draft.estimated_duration_min,
      xp_reward: draft.xp_reward,
      language: "en",
      sources: spec.sources,
    })
    .select("id")
    .single();

  if (unitErr || !unit) throw unitErr ?? new Error("unit insert failed");
  const unitId = unit.id as string;

  // Variant
  const { error: variantErr } = await supabase.from("unit_variants").insert({
    unit_id: unitId,
    variant_type: spec.variant_type,
    concept_body: draft.concept_body,
    concept_duration_min: draft.concept_duration_min,
    example_count: draft.example_count,
  });
  if (variantErr) throw variantErr;

  // Quiz questions
  const quizRows = draft.quiz_questions.map((q, i) => ({
    unit_id: unitId,
    question_i18n: q.question_i18n,
    choices: q.choices,
    correct_index: q.correct_index,
    explanation_i18n: q.explanation_i18n,
    order_index: i,
    difficulty: q.difficulty,
  }));
  const { error: quizErr } = await supabase.from("unit_quiz_questions").insert(quizRows);
  if (quizErr) throw quizErr;

  // Practice items
  const practiceRows = draft.practice_items.map((p, i) => ({
    unit_id: unitId,
    item_type: p.item_type,
    payload: p.payload,
    required_tier: p.required_tier,
    order_index: i,
  }));
  const { error: practiceErr } = await supabase.from("unit_practice_items").insert(practiceRows);
  if (practiceErr) throw practiceErr;

  console.log(
    `    ✓ inserted unit ${unitId} (variant + ${quizRows.length} quiz + ${practiceRows.length} practice)`
  );
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------

async function main() {
  console.log("Suno — İlk ünite içerik seed'i");
  console.log("================================");
  console.log(`Target: ${UNITS_TO_SEED.length} ünite`);
  console.log("");

  mkdirSync(DRAFT_DIR, { recursive: true });

  const { packById, levelById } = await loadParentIds();
  console.log(`Loaded parents: ${packById.size} packs + ${levelById.size} CEFR levels`);
  console.log("");

  let generated = 0;
  let inserted = 0;
  const failures: Array<{ code: string; step: string; err: unknown }> = [];

  for (const spec of UNITS_TO_SEED) {
    console.log(`[${spec.code}]`);
    try {
      const draft = await generateUnit(spec);
      generated++;

      // Draft'ı disk'e yaz — audit trail
      const draftPath = join(DRAFT_DIR, `${spec.code}.json`);
      writeFileSync(draftPath, JSON.stringify(draft, null, 2));
      console.log(`    ✓ draft saved → ${draftPath}`);

      // Parent id lookup
      const parentId =
        spec.parent_type === "scenario_pack"
          ? packById.get(spec.parent_code)
          : levelById.get(spec.parent_code);
      if (!parentId) {
        throw new Error(`parent not found: ${spec.parent_type}/${spec.parent_code}`);
      }

      await insertUnit(spec, draft, parentId);
      inserted++;
    } catch (err) {
      const errMsg = err instanceof Error
        ? err.message
        : typeof err === "object" && err !== null && "message" in err
        ? (err as { message?: unknown }).message
        : JSON.stringify(err);
      console.error(`    ✗ FAILED: ${errMsg}`);
      if (typeof err === "object" && err !== null) {
        console.error(`      details:`, JSON.stringify(err, null, 2).slice(0, 400));
      }
      failures.push({
        code: spec.code,
        step: generated < UNITS_TO_SEED.indexOf(spec) + 1 ? "generate" : "insert",
        err,
      });
    }
    console.log("");
  }

  console.log("================================");
  console.log(`Özet: ${generated} draft üretildi, ${inserted} DB'ye insert edildi.`);
  if (failures.length > 0) {
    console.log("");
    console.log("Başarısızlıklar:");
    for (const f of failures) {
      console.log(`  - ${f.code} @ ${f.step}: ${f.err instanceof Error ? f.err.message : String(f.err)}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
