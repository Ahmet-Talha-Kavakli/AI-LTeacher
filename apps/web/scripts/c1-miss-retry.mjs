import fs from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const env = await fs.readFile("/Users/talha/Desktop/AI-LTeacher/apps/web/.env.local", "utf8");
const readVar = (n) => {
  const line = env.split("\n").find((l) => l.startsWith(`${n}=`));
  return line ? line.slice(n.length + 1).trim() : "";
};
const KEY = readVar("ANTHROPIC_API_KEY");
const supabase = createClient(readVar("NEXT_PUBLIC_SUPABASE_URL"), readVar("SUPABASE_SERVICE_ROLE_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const { data: levels } = await supabase.from("cefr_levels").select("id,code");
const c1Id = levels.find((l) => l.code === "C1").id;

const SYSTEM = `You are Suno's C1-level (Advanced) curriculum designer. Return ONLY raw JSON matching the given shape. No prose, no markdown fences.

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
C1: complex noun phrases, causatives, participle clauses, hedging, discourse markers, sophisticated collocations.`;

const desc = `Cambridge Empower C1 Unit 4: "Consciousness". Grammar: complex noun phrases; have/get causatives (have sth done, get sb to do sth). Vocab: instinct + reason (intuition, rational, gut feeling); memory (recall, retention, forget). Everyday English: being tactful in formal discussions. Writing: integrated reading + writing task.`;
const prompt = `Design C1 Cambridge Unit 4: "Consciousness" — complex noun phrases, have/get causatives, instinct/reason + memory vocab, tactful formal discussion. Return the JSON now.`;

console.log("[akademi_c1_04_consciousness]");
const resp = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: { "content-type":"application/json", "x-api-key":KEY, "anthropic-version":"2023-06-01" },
  body: JSON.stringify({ model:"claude-opus-4-7", max_tokens:8000, system:SYSTEM, messages:[{role:"user",content:prompt}] }),
});
if (!resp.ok) { console.error("HTTP", resp.status, await resp.text()); process.exit(1); }
const data = await resp.json();
let text = data.content[0].text.trim();
if (text.startsWith("```")) text = text.replace(/^```(json)?\n?/,"").replace(/\n?```$/,"");
const draft = JSON.parse(text);
console.log(`  parsed: ${draft.quiz_questions.length} quiz, ${draft.practice_items.length} practice`);

const { data: unit, error: uErr } = await supabase.from("units").insert({
  parent_type: "cefr_level",
  parent_id: c1Id,
  title_i18n: draft.title_i18n,
  concept_topic: "consciousness",
  concept_topic_desc: desc,
  order_index: 4,
  estimated_duration_min: draft.estimated_duration_min,
  xp_reward: draft.xp_reward,
  language: "en",
  sources: [{ name: "Cambridge English Empower Advanced (2nd ed.) - contents outline" }],
}).select("id").single();
if (uErr) throw uErr;

await supabase.from("unit_variants").insert({
  unit_id: unit.id, variant_type: "standard",
  concept_body: draft.concept_body,
  concept_duration_min: draft.concept_duration_min,
  example_count: draft.example_count,
});
await supabase.from("unit_quiz_questions").insert(draft.quiz_questions.map((q,i)=>({
  unit_id: unit.id, question_i18n: q.question_i18n, choices: q.choices,
  correct_index: q.correct_index, explanation_i18n: q.explanation_i18n,
  order_index: i, difficulty: q.difficulty,
})));
await supabase.from("unit_practice_items").insert(draft.practice_items.map((p,i)=>({
  unit_id: unit.id, item_type: p.item_type, payload: p.payload,
  required_tier: p.required_tier ?? "free", order_index: i,
})));
console.log(`  ✓ inserted ${unit.id}`);
