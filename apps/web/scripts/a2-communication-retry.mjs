// A2 communication retry via raw Anthropic HTTP API (no SDK).
import fs from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const env = await fs.readFile("/Users/talha/Desktop/AI-LTeacher/apps/web/.env.local", "utf8");
const readVar = (n) => {
  const line = env.split("\n").find((l) => l.startsWith(`${n}=`));
  return line ? line.slice(n.length + 1).trim() : "";
};

const ANTHROPIC_KEY = readVar("ANTHROPIC_API_KEY");
const supabase = createClient(
  readVar("NEXT_PUBLIC_SUPABASE_URL"),
  readVar("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const { data: levels } = await supabase.from("cefr_levels").select("id,code");
const a2Id = levels.find((l) => l.code === "A2").id;

const SYSTEM = `You are Suno's A2-level curriculum designer. Return ONLY raw JSON matching the given shape. No prose, no markdown fences.

JSON shape (exact keys):
{
  "title_i18n": {"tr": string, "en": string, "es": string},
  "estimated_duration_min": int 5-60,
  "xp_reward": int 10-50,
  "concept_body": {
    "intro": string 100-500 chars,
    "sections": [{"heading": string, "body": string 100-400 chars}] (EXACTLY 3),
    "examples": [{"target": string, "translation_slot": true}] (4-6 items)
  },
  "concept_duration_min": int 3-20,
  "example_count": int 3-6,
  "quiz_questions": [{
    "question_i18n": {"tr": string, "en": string, "es": string},
    "choices": [{"target": string, "i18n": {"tr": string, "en": string, "es": string}}] (EXACTLY 4),
    "correct_index": int 0-3,
    "explanation_i18n": {"tr": string, "en": string, "es": string},
    "difficulty": "easy" | "medium" | "hard"
  }] (EXACTLY 8),
  "practice_items": [
    {"item_type": "drill", "payload": {"prompts": [{"stem": string, "expected_response": string}]} (5-6 prompts), "required_tier": "free"},
    {"item_type": "conversation_role", "payload": {"scenario": string (30+ chars), "user_role": string, "ai_role": string, "opening_line": string, "max_duration_seconds": 600}, "required_tier": "free"}
  ]
}

Quiz integrity: NEVER put the correct answer verbatim in question_i18n. All 4 choices distinct and non-empty.
Level A2: comparatives + superlatives, no conditionals/idioms. Natural spoken English.`;

const USER = `Design A2 Cambridge Unit 10: "Communication".
- Grammar: comparative adjectives (faster, more useful, better); superlative adjectives (the fastest, the most useful, the best)
- Vocabulary: IT collocations (send a message, install an app, upload a photo, block a caller); high numbers (thousands, millions, billions)
- Everyday English: asking for help; checking instructions
- Writing outcome: a post expressing an opinion

Return the JSON now.`;

console.log("Calling Opus 4.7...");
const resp = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-api-key": ANTHROPIC_KEY,
    "anthropic-version": "2023-06-01",
  },
  body: JSON.stringify({
    model: "claude-opus-4-7",
    max_tokens: 8000,
    system: SYSTEM,
    messages: [{ role: "user", content: USER }],
  }),
});

if (!resp.ok) {
  console.error("HTTP", resp.status, await resp.text());
  process.exit(1);
}
const data = await resp.json();
let text = data.content[0].text.trim();
if (text.startsWith("```")) {
  text = text.replace(/^```(json)?\n?/, "").replace(/\n?```$/, "");
}
await fs.writeFile("/tmp/a2-communication.json", text);
console.log(`Raw saved. Length: ${text.length}`);

const draft = JSON.parse(text);
if (!draft.title_i18n?.tr || !draft.quiz_questions?.length) {
  throw new Error("draft failed sanity check");
}
console.log(`Parsed: ${draft.quiz_questions.length} quiz, ${draft.practice_items?.length ?? 0} practice`);

const { data: unit, error: uErr } = await supabase
  .from("units")
  .insert({
    parent_type: "cefr_level",
    parent_id: a2Id,
    title_i18n: draft.title_i18n,
    concept_topic: "communication",
    concept_topic_desc:
      "Cambridge Empower A2 Unit 10 (Communication) - comparative/superlative adjectives, IT collocations, asking for help.",
    order_index: 10,
    estimated_duration_min: draft.estimated_duration_min,
    xp_reward: draft.xp_reward,
    language: "en",
    sources: [{ name: "Cambridge English Empower Elementary (2nd ed.) - contents outline" }],
  })
  .select("id")
  .single();
if (uErr) throw uErr;
console.log(`unit inserted: ${unit.id}`);

const { error: vErr } = await supabase.from("unit_variants").insert({
  unit_id: unit.id,
  variant_type: "standard",
  concept_body: draft.concept_body,
  concept_duration_min: draft.concept_duration_min,
  example_count: draft.example_count,
});
if (vErr) throw vErr;

const { error: qErr } = await supabase.from("unit_quiz_questions").insert(
  draft.quiz_questions.map((q, i) => ({
    unit_id: unit.id,
    question_i18n: q.question_i18n,
    choices: q.choices,
    correct_index: q.correct_index,
    explanation_i18n: q.explanation_i18n,
    order_index: i,
    difficulty: q.difficulty,
  }))
);
if (qErr) throw qErr;

const { error: pErr } = await supabase.from("unit_practice_items").insert(
  draft.practice_items.map((p, i) => ({
    unit_id: unit.id,
    item_type: p.item_type,
    payload: p.payload,
    required_tier: p.required_tier ?? "free",
    order_index: i,
  }))
);
if (pErr) throw pErr;

console.log(`✓ A2 communication complete: ${unit.id}`);
