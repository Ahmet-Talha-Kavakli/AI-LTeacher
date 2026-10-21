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
// Batch C — Akademi A1 → 12 total + Sınav Hazırlık → 9 total + a couple of
// Sokak Dili adds. Assumes batches A + B already ran; new order indices
// continue where B left off.
// Cost estimate: ~$5 total (Opus 4.7, cached system prompt).
// ===========================================================================

const UNITS_TO_SEED: UnitSpec[] = [
  // --- Akademi A1 continuation (6 -> 10 units) ------------------------------
  {
    code: "akademi_a1_07_colors_descriptions",
    parent_type: "cefr_level",
    parent_code: "A1",
    concept_topic: "colors_and_simple_descriptions",
    concept_topic_desc:
      "Colors + simple adjective+noun word order for describing things: 'a red car', 'blue eyes', 'a big house'. Teaches common colors, basic adjectives (big/small, new/old, nice/bad), and the 'article + adjective + noun' order that A1 learners often mis-order.",
    order_index: 7,
    variant_type: "standard",
    cefr_target: "A1",
    sources: [
      { name: "British Council LearnEnglish — Colours and descriptions" },
    ],
  },
  {
    code: "akademi_a1_08_places_city",
    parent_type: "cefr_level",
    parent_code: "A1",
    concept_topic: "places_in_the_city",
    concept_topic_desc:
      "Places-in-the-city vocab + 'there is / there are' + basic prepositions of place (in, on, at, near, next to, between): 'There's a pharmacy on the corner', 'The bank is next to the supermarket'. A learner should be able to say where a place is and what's in their neighborhood.",
    order_index: 8,
    variant_type: "standard",
    cefr_target: "A1",
    sources: [
      { name: "British Council LearnEnglish — Places in town" },
      { name: "Murphy — Essential Grammar in Use, Unit 37" },
    ],
  },
  {
    code: "akademi_a1_09_daily_routine",
    parent_type: "cefr_level",
    parent_code: "A1",
    concept_topic: "daily_routine_present_simple",
    concept_topic_desc:
      "Present simple for daily routine: 'I wake up at 7', 'She works from home', 'We usually have dinner at 8'. Covers frequency adverbs (always/usually/often/sometimes/never) and -s ending in 3rd person singular ('he works', 'she takes').",
    order_index: 9,
    variant_type: "standard",
    cefr_target: "A1",
    sources: [
      { name: "Murphy — Essential Grammar in Use, Units 5-6" },
      { name: "British Council LearnEnglish — Daily routine" },
    ],
  },
  {
    code: "akademi_a1_10_hobbies_free_time",
    parent_type: "cefr_level",
    parent_code: "A1",
    concept_topic: "hobbies_and_free_time",
    concept_topic_desc:
      "Talking about hobbies + free-time vocab + verb+ing patterns: 'I like reading', 'She loves cooking', 'They hate running'. Includes common hobby verbs (playing, watching, listening to, going to), 'How often do you…?' questions, and the difference between like/love/hate patterns.",
    order_index: 10,
    variant_type: "standard",
    cefr_target: "A1",
    sources: [
      { name: "British Council LearnEnglish — Hobbies" },
    ],
  },

  // --- Sınav Hazırlık (Hedef) additions (5 -> 8 units) -------------------
  //
  // Note: sinav_01 (ielts_speaking_part1_introduction) previously failed
  // schema validation. Retried here as sinav_06 with a tighter concept
  // description that gives Opus less room to drift.
  {
    code: "sinav_06_ielts_speaking_part1_retry",
    parent_type: "scenario_pack",
    parent_code: "sinav_hazirlik",
    concept_topic: "ielts_speaking_part1_intro_full",
    concept_topic_desc:
      "IELTS Speaking Part 1: warm-up interview questions (4-5 minutes). Cover the three question themes examiners rotate — home, work/study, and one personal topic (food, hobbies, weather, etc.). Teach the 3-sentence pattern (direct answer + one specific detail + one personal spin) and the natural fillers examiners score positively ('well', 'to be honest'). Avoid overly formal answers.",
    order_index: 6,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "IELTS Official Practice Materials — Speaking Part 1" },
      { name: "IDP IELTS — Speaking Part 1 sample interviews" },
    ],
  },
  {
    code: "sinav_07_ielts_writing_task2_essay",
    parent_type: "scenario_pack",
    parent_code: "sinav_hazirlik",
    concept_topic: "ielts_writing_task2_opinion_essay",
    concept_topic_desc:
      "IELTS Writing Task 2: 250-word opinion essay in 40 minutes. The 4-paragraph structure (intro with clear thesis → body 1 with reason + example → body 2 with second reason + example → conclusion re-stating). Signposting phrases ('firstly', 'in addition', 'to sum up'), avoiding memorised chunks, and hitting Task Response, Coherence, Lexical Resource, Grammar bands.",
    order_index: 7,
    variant_type: "standard",
    cefr_target: "B2",
    sources: [
      { name: "IELTS Liz — Writing Task 2 lessons" },
      { name: "Cambridge IELTS 15-17 sample band 7+ essays" },
    ],
  },
  {
    code: "sinav_08_toefl_integrated_writing",
    parent_type: "scenario_pack",
    parent_code: "sinav_hazirlik",
    concept_topic: "toefl_integrated_writing_task",
    concept_topic_desc:
      "TOEFL Integrated Writing: 3-minute reading + 2-minute lecture + 20-minute 150-225-word response. Teach the compare/contrast structure: intro summarising what reading claims, then 3 body paragraphs each explaining how a lecture point challenges a corresponding reading point. Reporting verbs ('the professor argues', 'the passage claims') and paraphrasing techniques.",
    order_index: 8,
    variant_type: "standard",
    cefr_target: "B2",
    sources: [
      { name: "ETS TOEFL iBT Free Practice — Writing" },
      { name: "Magoosh TOEFL Integrated Writing guide" },
    ],
  },
  {
    code: "sinav_09_toefl_listening_notes",
    parent_type: "scenario_pack",
    parent_code: "sinav_hazirlik",
    concept_topic: "toefl_listening_note_taking",
    concept_topic_desc:
      "TOEFL Listening: 3-5 minute academic lectures + 2-3 minute campus conversations. Teach a compact note-taking template (main idea line, sub-point columns, examples in shorthand), signal-phrase spotting ('the key point here is…', 'contrary to popular belief'), and how to distinguish stated info from tone/attitude questions.",
    order_index: 9,
    variant_type: "standard",
    cefr_target: "B2",
    sources: [
      { name: "ETS TOEFL iBT Free Practice — Listening" },
      { name: "Magoosh TOEFL Listening note-taking guide" },
    ],
  },

  // --- Sokak Dili additions (5 -> 7 units) ------------------------------
  {
    code: "sokak_dili_06_apologising_sincerely",
    parent_type: "scenario_pack",
    parent_code: "sokak_dili",
    concept_topic: "apologising_and_making_it_up",
    concept_topic_desc:
      "Casual sincere apologies + making it up to someone: 'I'm so sorry, that was on me', 'Let me make it up to you — coffee's on me', 'I completely dropped the ball'. Includes lightweight self-blame idioms, tone-matching ('my bad' vs 'I truly apologise'), and reciprocal moves that keep friendships intact.",
    order_index: 6,
    variant_type: "sprint",
    cefr_target: "A2",
    sources: [
      { name: "British Council LearnEnglish — Apologising" },
    ],
  },
  {
    code: "sokak_dili_07_giving_opinions",
    parent_type: "scenario_pack",
    parent_code: "sokak_dili",
    concept_topic: "giving_opinions_casually",
    concept_topic_desc:
      "Sharing opinions in casual conversation: 'I feel like…', 'personally, I think…', 'not gonna lie, I'm on the fence'. Includes hedging ('kinda', 'sort of', 'I guess'), disagreeing politely with a friend ('yeah but hear me out'), and how to invite others' opinions ('what do you make of it?').",
    order_index: 7,
    variant_type: "sprint",
    cefr_target: "A2",
    sources: [
      { name: "British Council LearnEnglish — Expressing opinions" },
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
