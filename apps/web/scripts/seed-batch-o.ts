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
// Batch I — C1 foundation (6 units). Completes the CEFR staircase to C1.
// Every spec tight (≤3 sections, ≤500 chars per section body) so Opus stays
// inside schema bounds.
// ===========================================================================


// ===========================================================================
// Batch J — C1 order-5 refill (discourse_markers hit Zod drift on batch I)
// with tighter concept desc. Also adds B2 units 7-10 to complete the tier.
// ===========================================================================


// ===========================================================================
// Batch K — C1 completion (units 7-10) so CEFR staircase is fully sealed.
// Every spec ≤3 short sections (<400 chars each).
// ===========================================================================


// ===========================================================================
// Batch L — Sokak Dili grow (8-10). Rounds out the casual-talk scenario
// pack. Every spec ≤3 short sections.
// ===========================================================================


// ===========================================================================
// Batch M - Sinav Hazirlik grow (10-12). Adds Cambridge FCE + IELTS Listening
// + academic vocab strategies. Each spec <=3 sections, <=400 chars each.
// ===========================================================================


// ===========================================================================
// Batch N - sinav_11 (IELTS listening map) retry with tighter spec.
// ===========================================================================


// ===========================================================================
// Batch O - Yolcu (Traveler) + Profesyonel (Professional) foundation.
// Both packs were empty; a user picking either landed on nothing.
// 5 units each, tight specs.
// ===========================================================================

const UNITS_TO_SEED: UnitSpec[] = [
  // --- Yolcu (Traveler) 1-5 ---
  {
    code: "yolcu_01_airport_check_in",
    parent_type: "scenario_pack",
    parent_code: "yolcu",
    concept_topic: "airport_check_in_security",
    concept_topic_desc:
      "Getting through the airport: check-in, security, boarding. Exactly 3 SHORT sections (each under 400 chars): (1) at the check-in desk ('I'd like to check in for the flight to X', 'window seat, please', 'I have one bag to check'), (2) at security ('please empty your pockets', 'laptop out of the bag', 'shoes on the tray'), (3) at the gate ('what's the boarding time?', 'is the flight on time?', 'gate change'). Every quiz choice MUST be a non-empty string.",
    order_index: 1,
    variant_type: "sprint",
    cefr_target: "A2",
    sources: [
      { name: "British Council LearnEnglish - At the airport" },
    ],
  },
  {
    code: "yolcu_02_hotel_stay",
    parent_type: "scenario_pack",
    parent_code: "yolcu",
    concept_topic: "hotel_check_in_and_requests",
    concept_topic_desc:
      "Hotel English: booking to checkout. Exactly 3 SHORT sections (each under 400 chars): (1) check-in ('I have a reservation under X', 'a room for two nights', 'is breakfast included?'), (2) common requests ('could I have a wake-up call?', 'the WiFi password, please', 'more towels'), (3) polite complaints and checkout ('the AC isn't working', 'could you send someone up?', 'I'd like to check out, please'). Every quiz choice MUST be a non-empty string.",
    order_index: 2,
    variant_type: "sprint",
    cefr_target: "A2",
    sources: [
      { name: "British Council LearnEnglish - At the hotel" },
    ],
  },
  {
    code: "yolcu_03_directions",
    parent_type: "scenario_pack",
    parent_code: "yolcu",
    concept_topic: "asking_directions_transport",
    concept_topic_desc:
      "Getting around a new city. Exactly 3 SHORT sections (each under 400 chars): (1) asking for directions ('excuse me, how do I get to X?', 'is it walking distance?', 'which way to the main square?'), (2) public transport ('a return ticket to X', 'does this bus go to the museum?', 'where do I get off?'), (3) taxi/rideshare ('to this address, please', 'can you drop me here?', 'how much is it going to be?'). Every quiz choice MUST be a non-empty string.",
    order_index: 3,
    variant_type: "sprint",
    cefr_target: "A2",
    sources: [
      { name: "British Council LearnEnglish - Directions" },
    ],
  },
  {
    code: "yolcu_04_restaurant_travel",
    parent_type: "scenario_pack",
    parent_code: "yolcu",
    concept_topic: "restaurant_ordering_traveler",
    concept_topic_desc:
      "Eating out while traveling. Exactly 3 SHORT sections (each under 400 chars): (1) getting seated + ordering ('a table for two, please', 'could I see the menu?', 'I'd like the fish, medium'), (2) dietary needs ('I'm vegetarian', 'no dairy, please', 'is this dish spicy?'), (3) paying ('could we have the bill?', 'can I pay by card?', 'keep the change'). Every quiz choice MUST be a non-empty string.",
    order_index: 4,
    variant_type: "sprint",
    cefr_target: "A2",
    sources: [
      { name: "British Council LearnEnglish - Restaurant" },
    ],
  },
  {
    code: "yolcu_05_emergency_pharmacy",
    parent_type: "scenario_pack",
    parent_code: "yolcu",
    concept_topic: "emergencies_pharmacy_traveler",
    concept_topic_desc:
      "When something goes wrong while traveling. Exactly 3 SHORT sections (each under 400 chars): (1) pharmacy visits ('I have a headache', 'do you have something for a sore throat?', 'is a prescription needed?'), (2) minor emergencies ('I've lost my wallet', 'where's the nearest hospital?', 'I need to call my embassy'), (3) travel insurance basics ('I'd like to make a claim', 'can I get a police report?'). Every quiz choice MUST be a non-empty string.",
    order_index: 5,
    variant_type: "sprint",
    cefr_target: "A2",
    sources: [
      { name: "British Council LearnEnglish - Health and emergencies" },
    ],
  },

  // --- Profesyonel (Professional) 1-5 ---
  {
    code: "profesyonel_01_self_intro_meetings",
    parent_type: "scenario_pack",
    parent_code: "profesyonel",
    concept_topic: "professional_self_introduction_meetings",
    concept_topic_desc:
      "Introducing yourself professionally in meetings. Exactly 3 SHORT sections (each under 400 chars): (1) basic intro ('I'm X from the marketing team', 'I've been with the company for three years'), (2) explaining your role ('my main responsibility is', 'I focus on', 'I work closely with'), (3) closing the intro warmly ('good to meet you all', 'looking forward to working together'). Every quiz choice MUST be a non-empty string.",
    order_index: 1,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "British Council BusinessEnglish - Meetings" },
    ],
  },
  {
    code: "profesyonel_02_email_writing",
    parent_type: "scenario_pack",
    parent_code: "profesyonel",
    concept_topic: "professional_email_writing",
    concept_topic_desc:
      "Writing clear professional emails. Exactly 3 SHORT sections (each under 400 chars): (1) subject + opening ('Hi X', 'Dear X' vs 'Hi team' - matching the register to the recipient), (2) the request or update in one clear paragraph ('just following up on...', 'could you send me...', 'quick update on...'), (3) closing lines ('let me know if any questions', 'best', 'regards' - which sign-off fits which tone). Every quiz choice MUST be a non-empty string.",
    order_index: 2,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "British Council BusinessEnglish - Email writing" },
    ],
  },
  {
    code: "profesyonel_03_meeting_participation",
    parent_type: "scenario_pack",
    parent_code: "profesyonel",
    concept_topic: "meeting_participation_phrases",
    concept_topic_desc:
      "Participating in a meeting confidently. Exactly 3 SHORT sections (each under 400 chars): (1) asking to speak + adding a point ('can I jump in?', 'I'd like to add', 'building on that'), (2) agreeing + politely disagreeing ('good point', 'I see it slightly differently', 'that's fair, but'), (3) checking understanding + confirming next steps ('so if I understood, X?', 'to recap', 'who's owning this?'). Every quiz choice MUST be a non-empty string.",
    order_index: 3,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "British Council BusinessEnglish - Meetings" },
    ],
  },
  {
    code: "profesyonel_04_presenting_basics",
    parent_type: "scenario_pack",
    parent_code: "profesyonel",
    concept_topic: "presentation_signposting_basics",
    concept_topic_desc:
      "Giving a short business presentation. Exactly 3 SHORT sections (each under 400 chars): (1) opening + agenda ('thanks for having me', 'today I'll walk you through three things'), (2) signposting between sections ('moving on to', 'the second point is', 'let me switch gears'), (3) closing + Q&A ('to sum up', 'happy to take questions', 'we can dig into details after'). Every quiz choice MUST be a non-empty string.",
    order_index: 4,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "British Council BusinessEnglish - Presentations" },
    ],
  },
  {
    code: "profesyonel_05_small_talk_office",
    parent_type: "scenario_pack",
    parent_code: "profesyonel",
    concept_topic: "office_small_talk_safe_topics",
    concept_topic_desc:
      "Coffee-break small talk that stays professional. Exactly 3 SHORT sections (each under 400 chars): (1) safe openers ('how's your week going?', 'anything fun planned for the weekend?', 'busy morning?'), (2) neutral topics + brief opinions ('the coffee here is actually decent', 'did you catch the game?'), (3) exiting smoothly ('better get back to my desk', 'nice chatting', 'catch you later'). Every quiz choice MUST be a non-empty string.",
    order_index: 5,
    variant_type: "standard",
    cefr_target: "B1",
    sources: [
      { name: "British Council BusinessEnglish - Small talk" },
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
