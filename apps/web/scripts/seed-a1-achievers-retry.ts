// One-off retry for A1 unit 11 (achievers) — original batch hit Zod drift.
// Uses a tighter concept description that keeps the model inside schema.

import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { generateObject } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MODEL = anthropic("claude-opus-4-7");
const DRAFT_DIR = join(process.cwd(), "content-drafts");

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// Same Zod schema as seed-cambridge.ts (v1 unit shape).
const I18nText = z.object({ tr: z.string().min(1), en: z.string().min(1), es: z.string().min(1) });
const ConceptExample = z.object({
  target: z.string().min(3),
  translation_slot: z.boolean().default(true),
  audio_hint: z.string().optional(),
});
const ConceptBody = z.object({
  intro: z.string().min(50).max(600),
  sections: z.array(z.object({
    heading: z.string().min(2).max(80),
    body: z.string().min(30).max(800),
  })).min(2).max(4),
  examples: z.array(ConceptExample).min(3).max(6),
});
const QuizChoice = z.object({ target: z.string().min(1).max(140), i18n: I18nText });
const QuizQuestion = z.object({
  question_i18n: I18nText,
  choices: z.array(QuizChoice).length(4),
  correct_index: z.number().int().min(0).max(3),
  explanation_i18n: I18nText,
  difficulty: z.enum(["easy", "medium", "hard"]),
});
const DrillPrompt = z.object({ stem: z.string().min(3), expected_response: z.string().min(1), hint: z.string().optional() });
const DrillPayload = z.object({ prompts: z.array(DrillPrompt).min(4).max(8) });
const ConversationRolePayload = z.object({
  scenario: z.string().min(20),
  user_role: z.string().min(3),
  ai_role: z.string().min(3),
  opening_line: z.string().min(3),
  max_duration_seconds: z.number().int().positive().max(1800).default(600),
});
const PracticeItem = z.discriminatedUnion("item_type", [
  z.object({ item_type: z.literal("drill"), payload: DrillPayload, required_tier: z.enum(["free","plus","pro"]).default("free") }),
  z.object({ item_type: z.literal("conversation_role"), payload: ConversationRolePayload, required_tier: z.enum(["free","plus","pro"]).default("free") }),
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

const SYSTEM = `You are Suno's language-curriculum designer. Produce ORIGINAL teaching content aligned with the Cambridge Empower A1 Unit 11 outline. DO NOT copy Cambridge textbook wording.

STRICT schema constraints:
- concept_body.sections: EXACTLY 3 sections, each body <= 400 chars.
- Every quiz choice target: non-empty, distinct within the question.
- 8 quiz questions.
- 1 drill with 6 prompts, 1 conversation_role.
- question_i18n MUST NOT contain the correct answer verbatim.

LEVEL: A1 (Starter). Use present simple, common verbs, everyday vocabulary. NO conditionals, NO idioms.

DO NOT wrap output in \`\`\` fences. Return raw JSON matching the schema exactly.`;

const USER_PROMPT = `Design an A1 unit with these parameters:
- CEFR: A1 (Starter)
- Order in level: 11
- Cambridge outline for Unit 11 (Achievers):
  - Grammar: object pronouns (me, you, him, her, it, us, them); can for ability (positive/negative/question)
  - Vocabulary: life events (was born, met, married, retired); years (nineteen ninety, two thousand); abilities (swim, drive, play piano); adverbs (very well, quite well, not very well)
  - Everyday English: talking about opinions ("I think it's great", "I don't like it", "Do you like it?")
  - Writing outcome: an email to a friend
- Title: "Achievers"

Produce ORIGINAL JSON now (no Cambridge textbook wording).`;

async function main() {
  console.log("[akademi_a1_11_achievers retry]");
  const { object } = await generateObject({
    model: MODEL,
    schema: UnitDraft,
    system: SYSTEM,
    prompt: USER_PROMPT,
    providerOptions: {
      anthropic: { cacheControl: { type: "ephemeral" } },
    },
  });
  mkdirSync(DRAFT_DIR, { recursive: true });
  writeFileSync(join(DRAFT_DIR, "akademi_a1_11_achievers_retry.json"), JSON.stringify(object, null, 2));
  console.log("draft saved");

  const { data: levels } = await supabase.from("cefr_levels").select("id,code");
  const a1Id = levels?.find((l) => l.code === "A1")?.id;
  if (!a1Id) throw new Error("A1 level not found");

  const { data: unit, error: uErr } = await supabase
    .from("units")
    .insert({
      parent_type: "cefr_level",
      parent_id: a1Id,
      title_i18n: object.title_i18n,
      concept_topic: "achievers",
      concept_topic_desc:
        "Cambridge Empower A1 Unit 11 (Achievers) - object pronouns, can for ability, life events, opinion talk.",
      order_index: 11,
      estimated_duration_min: object.estimated_duration_min,
      xp_reward: object.xp_reward,
      language: "en",
      sources: [{ name: "Cambridge English Empower Starter (2nd ed.) - contents outline" }],
    })
    .select("id")
    .single();
  if (uErr || !unit) throw uErr ?? new Error("unit insert failed");

  await supabase.from("unit_variants").insert({
    unit_id: unit.id,
    variant_type: "standard",
    concept_body: object.concept_body,
    concept_duration_min: object.concept_duration_min,
    example_count: object.example_count,
  });

  await supabase.from("unit_quiz_questions").insert(
    object.quiz_questions.map((q, i) => ({
      unit_id: unit.id,
      question_i18n: q.question_i18n,
      choices: q.choices,
      correct_index: q.correct_index,
      explanation_i18n: q.explanation_i18n,
      order_index: i,
      difficulty: q.difficulty,
    }))
  );

  await supabase.from("unit_practice_items").insert(
    object.practice_items.map((p, i) => ({
      unit_id: unit.id,
      item_type: p.item_type,
      payload: p.payload,
      required_tier: p.required_tier,
      order_index: i,
    }))
  );

  console.log(`✓ inserted ${unit.id}`);
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
