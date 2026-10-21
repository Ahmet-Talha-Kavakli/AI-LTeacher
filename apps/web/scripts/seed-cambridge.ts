// Cambridge Empower alignment - regenerates Akademi (cefr_level) content
// so unit topics, order, and coverage match Cambridge English Empower
// (2nd edition) contents-level structure.
//
// Approach: contents-level metadata from empower-curriculum.json is passed
// as concept_topic_desc to Opus, which then produces original teaching
// content (concept, examples, quizzes, drills) around that skeleton.
// NO copyrighted lesson text is copied - only unit titles + grammar/vocab
// labels + functional-language headings serve as the outline.
//
// Reuses seed-initial-units.ts helpers via a light dynamic import so we
// don't duplicate the AI + Supabase plumbing.

import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { generateObject } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MODEL = anthropic("claude-opus-4-7");
const DRAFT_DIR = join(process.cwd(), "content-drafts");

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// -----------------------------------------------------------------------------
// Curriculum loader
// -----------------------------------------------------------------------------

type EmpowerUnit = {
  n: number;
  title: string;
  grammar?: string[];
  vocabulary?: string[];
  everydayEnglish?: string;
  writing?: string;
  wordpower?: string;
};

type EmpowerLevel = {
  id: string;
  cefr: "A1" | "A2" | "B1" | "B1+" | "B2" | "C1";
  name: string;
  unitCount: number;
  units: EmpowerUnit[];
};

const CURRICULUM: { levels: EmpowerLevel[] } = JSON.parse(
  readFileSync(
    join(process.cwd(), "..", "..", "content", "curriculum", "cambridge-empower", "empower-curriculum.json"),
    "utf8"
  )
);

// -----------------------------------------------------------------------------
// Level slicing - which slice(s) to run this invocation.
// Set via CLI arg: `pnpm exec tsx scripts/seed-cambridge.ts a1`
// -----------------------------------------------------------------------------

const REQUESTED = process.argv.slice(2).map((s) => s.toLowerCase());
if (REQUESTED.length === 0) {
  console.error("Usage: seed-cambridge.ts <level> [level...]");
  console.error("Levels: a1 | a2 | b1 | b1plus | b2 | c1");
  process.exit(1);
}

// Cambridge has B1+ but our DB enum lacks it. Merge B1+ into B1 with
// order_index continuing after B1's 12 units (so B1 = 12 + 10 = 22 total).
function mergedCefr(id: string): "A1" | "A2" | "B1" | "B2" | "C1" {
  if (id === "b1plus") return "B1";
  return id.toUpperCase() as "A1" | "A2" | "B1" | "B2" | "C1";
}

function orderOffset(id: string): number {
  // B1+ units start at order 13 (right after B1 unit 12).
  return id === "b1plus" ? 12 : 0;
}

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

// -----------------------------------------------------------------------------
// Unit spec builder from Empower metadata
// -----------------------------------------------------------------------------

type UnitSpec = {
  code: string;
  parent_type: "cefr_level";
  parent_code: "A1" | "A2" | "B1" | "B2" | "C1";
  concept_topic: string;
  concept_topic_desc: string;
  order_index: number;
  variant_type: "standard";
  cefr_target: "A1" | "A2" | "B1" | "B2" | "C1";
  sources: { name: string }[];
};

function specFor(level: EmpowerLevel, unit: EmpowerUnit): UnitSpec {
  const cefr = mergedCefr(level.id);
  const off = orderOffset(level.id);
  const grammarLine = unit.grammar?.length ? unit.grammar.join("; ") : "";
  const vocabLine = unit.vocabulary?.length ? unit.vocabulary.join(", ") : "";
  const everydayLine = unit.everydayEnglish ?? "";
  const writingLine = unit.writing ?? "";
  const wordpowerLine = unit.wordpower ?? "";
  const parts = [
    `Cambridge Empower ${level.name} Unit ${unit.n}: "${unit.title}".`,
    grammarLine ? `Grammar focus: ${grammarLine}.` : "",
    vocabLine ? `Vocabulary: ${vocabLine}.` : "",
    everydayLine ? `Everyday English (functional): ${everydayLine}.` : "",
    writingLine ? `Writing outcome: ${writingLine}.` : "",
    wordpowerLine ? `Wordpower theme: ${wordpowerLine}.` : "",
    "Produce ORIGINAL teaching content targeting these outcomes. Do NOT copy Cambridge textbook wording. Keep concept sections to at most 3 short sections (<=400 chars each). Every quiz choice MUST be a non-empty string.",
  ];
  const desc = parts.filter(Boolean).join(" ");
  return {
    code: `akademi_${cefr.toLowerCase()}_${String(unit.n + off).padStart(2, "0")}_${slug(unit.title)}`,
    parent_type: "cefr_level",
    parent_code: cefr,
    concept_topic: slug(unit.title),
    concept_topic_desc: desc,
    order_index: unit.n + off,
    variant_type: "standard",
    cefr_target: cefr,
    sources: [
      { name: `Cambridge English Empower ${level.name} (2nd ed.) - contents outline` },
    ],
  };
}

// -----------------------------------------------------------------------------
// Zod output schema (v1 that matches insertUnit pipeline)
// -----------------------------------------------------------------------------

const I18nText = z.object({
  tr: z.string().min(1),
  en: z.string().min(1),
  es: z.string().min(1),
});

const ConceptExample = z.object({
  target: z.string().min(3),
  translation_slot: z.boolean().default(true),
  audio_hint: z.string().optional(),
});

const ConceptBody = z.object({
  intro: z.string().min(50).max(600),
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
// System prompt - critical: enforces "no answer in prompt" rule
// -----------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are Suno's language-curriculum designer. Produce ORIGINAL teaching material aligned with the Cambridge Empower syllabus outline, but you MUST NOT copy Cambridge textbook wording.

OUTPUT SHAPE
- title_i18n: {tr, en, es} - short unit title.
- concept_body:
  - intro: 2-4 sentence hook.
  - sections: 2-4 sections. Each: heading + body (markdown ok). Body <= 800 chars.
  - examples: 3-6 target-language example sentences (natural spoken English by default).
- quiz_questions: 6-10 multiple-choice. EACH question:
  - 4 choices, ALL non-empty and distinct.
  - question_i18n MUST NOT include the correct answer verbatim in any language.
  - The question is a task ("Which sentence is correct?", "Choose the natural English for TR"), not a giveaway ("Choose: (X)" where X is the answer).
  - Explanation says WHY the correct answer works. Don't insult wrong choices.
- practice_items: 1-4 items. Always include one 'drill' with 4-8 prompts.

QUIZ INTEGRITY RULES (STRICT)
- NEVER put the correct target sentence in parentheses in the question text.
- NEVER label the answer inline ("(correct)", "(right one)", etc.).
- Choices must all look plausible; distractors should be near-misses, not obviously silly.
- If the Q is "Which is the correct question form for 'meaning X'?", state X in Turkish MEANING only, not the English answer.

LEVEL CALIBRATION
- A1 (Starter): present simple/be, common daily vocab, basic possessives. Avoid conditionals/idioms.
- A2 (Elementary): past simple, present continuous, going-to, comparatives.
- B1 (Pre-int + Int): present perfect, all conditionals up to 2nd, passives, reported speech, modals.
- B2 (Upper-int): third conditional, mixed conditionals, advanced passives, relative clauses.
- C1 (Advanced): inversion, cleft, participle clauses, hedging, discourse markers, collocations.

LANGUAGE VOICE
- English: natural spoken register, prefer contractions (I'm, don't).
- Turkish: warm, informal 'sen' address.
- Spanish: neutral Latin American.

DO NOT wrap output in \`\`\` fences. Return raw JSON matching the schema exactly.`;

function buildUserPrompt(spec: UnitSpec): string {
  return `Design a Cambridge-aligned unit for Suno.

- Track: akademi
- CEFR: ${spec.cefr_target}
- Order in level: ${spec.order_index}
- Cambridge outline: ${spec.concept_topic_desc}

Produce the JSON draft now.`;
}

// -----------------------------------------------------------------------------
// Generation + insertion (parallels seed-initial-units.ts)
// -----------------------------------------------------------------------------

async function generateUnit(spec: UnitSpec): Promise<UnitDraft> {
  console.log(`  -> generating ${spec.code} (${spec.parent_code}, order ${spec.order_index})...`);
  const { object } = await generateObject({
    model: MODEL,
    schema: UnitDraft,
    system: SYSTEM_PROMPT,
    prompt: buildUserPrompt(spec),
    providerOptions: {
      anthropic: { cacheControl: { type: "ephemeral" } },
    },
  });
  return object;
}

async function loadParentIds() {
  const { data: levels, error } = await supabase
    .from("cefr_levels")
    .select("id, code");
  if (error) throw error;
  return new Map((levels ?? []).map((l) => [l.code, l.id]));
}

async function insertUnit(spec: UnitSpec, draft: UnitDraft, parentId: string): Promise<void> {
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

  const { error: variantErr } = await supabase.from("unit_variants").insert({
    unit_id: unitId,
    variant_type: spec.variant_type,
    concept_body: draft.concept_body,
    concept_duration_min: draft.concept_duration_min,
    example_count: draft.example_count,
  });
  if (variantErr) throw variantErr;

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

  const practiceRows = draft.practice_items.map((p, i) => ({
    unit_id: unitId,
    item_type: p.item_type,
    payload: p.payload,
    required_tier: p.required_tier,
    order_index: i,
  }));
  const { error: practiceErr } = await supabase.from("unit_practice_items").insert(practiceRows);
  if (practiceErr) throw practiceErr;

  console.log(`    ✓ inserted ${unitId} (variant + ${quizRows.length} quiz + ${practiceRows.length} practice)`);
}

// -----------------------------------------------------------------------------
// Delete existing units at the target (cefr, order_index) before inserting so
// we can iterate without hitting the unique constraint.
// -----------------------------------------------------------------------------

async function wipeLevel(cefrCode: "A1" | "A2" | "B1" | "B2" | "C1", parentId: string): Promise<void> {
  const { count: before } = await supabase
    .from("units")
    .select("id", { count: "exact", head: true })
    .eq("parent_type", "cefr_level")
    .eq("parent_id", parentId);
  if (!before) {
    console.log(`  (no existing units for ${cefrCode})`);
    return;
  }
  const { error } = await supabase
    .from("units")
    .delete()
    .eq("parent_type", "cefr_level")
    .eq("parent_id", parentId);
  if (error) throw error;
  console.log(`  wiped ${before} existing ${cefrCode} units (cascade removed variants/quiz/practice/progress)`);
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------

async function main() {
  console.log("Suno - Cambridge Empower alignment");
  console.log("===================================");
  console.log(`slices requested: ${REQUESTED.join(", ")}`);
  console.log("");

  mkdirSync(DRAFT_DIR, { recursive: true });
  const parents = await loadParentIds();

  const slicesToRun = CURRICULUM.levels.filter((l) => REQUESTED.includes(l.id));
  if (slicesToRun.length === 0) {
    console.error(`No matching slices for ${REQUESTED.join(", ")}. Available: ${CURRICULUM.levels.map((l) => l.id).join(", ")}`);
    process.exit(1);
  }

  // Wipe target CEFR level once per unique cefr code before generation
  const wipeSet = new Set<"A1" | "A2" | "B1" | "B2" | "C1">();
  for (const level of slicesToRun) wipeSet.add(mergedCefr(level.id));
  for (const cefr of wipeSet) {
    const pid = parents.get(cefr);
    if (!pid) throw new Error(`CEFR level ${cefr} not found in cefr_levels table`);
    // Only wipe if BOTH B1 and B1+ are requested (or the base level is requested).
    // If user requests only b1plus, we skip wipe to preserve existing B1.
    const wipingBase = slicesToRun.some((l) => l.id === cefr.toLowerCase() || (cefr === "B1" && l.id === "b1"));
    if (wipingBase) {
      console.log(`\n[wipe ${cefr}]`);
      await wipeLevel(cefr, pid);
    }
  }

  let generated = 0;
  let inserted = 0;
  const failures: { code: string; err: string }[] = [];

  for (const level of slicesToRun) {
    console.log(`\n=== ${level.cefr} - ${level.name} (${level.units.length} units) ===`);
    for (const unit of level.units) {
      const spec = specFor(level, unit);
      console.log(`\n[${spec.code}]`);
      try {
        const draft = await generateUnit(spec);
        generated++;
        writeFileSync(join(DRAFT_DIR, `${spec.code}.json`), JSON.stringify(draft, null, 2));
        const parentId = parents.get(spec.parent_code);
        if (!parentId) throw new Error(`parent ${spec.parent_code} missing`);
        await insertUnit(spec, draft, parentId);
        inserted++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`    ✗ FAILED: ${msg.slice(0, 200)}`);
        failures.push({ code: spec.code, err: msg });
      }
    }
  }

  console.log("\n===================================");
  console.log(`Özet: ${generated} draft, ${inserted} DB'ye insert`);
  if (failures.length) {
    console.log(`\nBaşarısızlıklar:`);
    for (const f of failures) console.log(`  - ${f.code}: ${f.err.slice(0, 150)}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
