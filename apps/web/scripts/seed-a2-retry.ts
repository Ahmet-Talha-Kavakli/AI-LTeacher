// One-off retry for A2 units 3 (daily_life) + 10 (communication).
// Both hit Zod drift in the main batch. Uses tighter constraints in the
// system prompt to keep the model in-schema.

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

const SYSTEM = `You are Suno's language-curriculum designer. Produce ORIGINAL Cambridge-aligned A2 teaching content. DO NOT copy Cambridge textbook wording.

STRICT schema constraints:
- concept_body.sections: EXACTLY 3 sections, each body <= 400 chars.
- Every quiz choice target: non-empty, distinct within the question.
- 8 quiz questions.
- 1 drill with 6 prompts, 1 conversation_role.
- question_i18n MUST NOT contain the correct answer verbatim.

LEVEL: A2 (Elementary). Present simple/continuous, past simple, going-to, comparatives, have got. Avoid conditionals.

DO NOT wrap output in \`\`\` fences. Return raw JSON matching the schema exactly.`;

type Spec = {
  order: number;
  topic: string;
  title: string;
  desc: string;
};

const SPECS: Spec[] = [
  {
    order: 3,
    topic: "daily_life",
    title: "Daily life",
    desc: `Cambridge Empower A2 Unit 3: "Daily life".
- Grammar: position of adverbs of frequency (always, usually, often, sometimes, never); have got (positive/negative/question)
- Vocabulary: time expressions (every day, on Mondays, at night); common verbs (get up, have breakfast, catch, take); technology (laptop, charger, headphones, app)
- Everyday English: making arrangements ("Are you free on Friday?", "How about Saturday morning?", "That works for me")
- Writing outcome: an informal email invitation`,
  },
  {
    order: 10,
    topic: "communication",
    title: "Communication",
    desc: `Cambridge Empower A2 Unit 10: "Communication".
- Grammar: comparative adjectives (faster, more useful, better); superlative adjectives (the fastest, the most useful, the best)
- Vocabulary: IT collocations (send a message, install an app, upload a photo, block a caller); high numbers (thousands, millions, billions)
- Everyday English: asking for help + checking instructions ("Could you show me how to...?", "So I just click here?", "Is that right?")
- Writing outcome: a post expressing an opinion`,
  },
];

function buildUserPrompt(s: Spec): string {
  return `Design an A2 Cambridge-aligned unit for Suno.

- Track: akademi
- CEFR: A2
- Order in level: ${s.order}
- Cambridge outline:
${s.desc}

Produce ORIGINAL JSON now (no Cambridge textbook wording).`;
}

async function main() {
  const { data: levels } = await supabase.from("cefr_levels").select("id,code");
  const a2Id = levels?.find((l) => l.code === "A2")?.id;
  if (!a2Id) throw new Error("A2 level not found");

  mkdirSync(DRAFT_DIR, { recursive: true });
  const failures: { topic: string; err: string }[] = [];

  for (const spec of SPECS) {
    console.log(`\n[akademi_a2_${String(spec.order).padStart(2, "0")}_${spec.topic}]`);
    try {
      const { object } = await generateObject({
        model: MODEL,
        schema: UnitDraft,
        system: SYSTEM,
        prompt: buildUserPrompt(spec),
        providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
      });
      writeFileSync(join(DRAFT_DIR, `akademi_a2_${String(spec.order).padStart(2, "0")}_${spec.topic}_retry.json`), JSON.stringify(object, null, 2));
      console.log(`  draft saved`);

      const { data: unit, error: uErr } = await supabase
        .from("units")
        .insert({
          parent_type: "cefr_level",
          parent_id: a2Id,
          title_i18n: object.title_i18n,
          concept_topic: spec.topic,
          concept_topic_desc: spec.desc,
          order_index: spec.order,
          estimated_duration_min: object.estimated_duration_min,
          xp_reward: object.xp_reward,
          language: "en",
          sources: [{ name: `Cambridge English Empower Elementary (2nd ed.) - contents outline` }],
        })
        .select("id")
        .single();
      if (uErr || !unit) throw uErr ?? new Error("unit insert failed");

      const { error: variantErr } = await supabase.from("unit_variants").insert({
        unit_id: unit.id,
        variant_type: "standard",
        concept_body: object.concept_body,
        concept_duration_min: object.concept_duration_min,
        example_count: object.example_count,
      });
      if (variantErr) throw variantErr;

      const { error: quizErr } = await supabase.from("unit_quiz_questions").insert(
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
      if (quizErr) throw quizErr;

      const { error: pErr } = await supabase.from("unit_practice_items").insert(
        object.practice_items.map((p, i) => ({
          unit_id: unit.id,
          item_type: p.item_type,
          payload: p.payload,
          required_tier: p.required_tier,
          order_index: i,
        }))
      );
      if (pErr) throw pErr;

      console.log(`  ✓ inserted ${unit.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`  ✗ FAILED: ${msg.slice(0, 300)}`);
      failures.push({ topic: spec.topic, err: msg });
    }
  }

  if (failures.length) {
    console.log(`\nFAIL count: ${failures.length}`);
    process.exit(1);
  }
  console.log(`\n✓ A2 retry complete`);
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
