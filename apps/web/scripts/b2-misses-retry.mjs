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
const b2Id = levels.find((l) => l.code === "B2").id;

const SYSTEM = `You are Suno's B2-level (Upper-intermediate) curriculum designer. Return ONLY raw JSON matching the given shape. No prose, no markdown fences.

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
B2 grammar range: third conditional, mixed conditionals, advanced passives, relative clauses, reported speech.`;

const SPECS = [
  {
    order: 5,
    topic: "chance",
    desc: `Cambridge Empower B2 Unit 5: "Chance". Grammar: future probability (likely/unlikely/may/might); future perfect + future continuous. Vocab: adjectives describing attitude, the natural world. Everyday English: responding to ideas, discussing pros/cons. Writing: argument for/against.`,
    prompt: `Design B2 Cambridge Unit 5: "Chance" — future probability, future perfect + future continuous, attitude adjectives + natural world vocab, discussing pros/cons. Return the JSON now.`,
  },
  {
    order: 9,
    topic: "discoveries",
    desc: `Cambridge Empower B2 Unit 9: "Discoveries". Grammar: relative clauses; reported speech + reporting verbs. Vocab: health, verbs of thought/knowledge. Everyday English: expressing uncertainty, clarifying misunderstandings. Writing: essay expressing viewpoint.`,
    prompt: `Design B2 Cambridge Unit 9: "Discoveries" — relative clauses, reported speech + reporting verbs, health + thought/knowledge verbs, uncertainty + clarifying. Return the JSON now.`,
  },
];

for (const spec of SPECS) {
  console.log(`\n[akademi_b2_${String(spec.order).padStart(2,"0")}_${spec.topic}]`);
  try {
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type":"application/json", "x-api-key":KEY, "anthropic-version":"2023-06-01" },
      body: JSON.stringify({ model:"claude-opus-4-7", max_tokens:8000, system:SYSTEM, messages:[{role:"user",content:spec.prompt}] }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${(await resp.text()).slice(0,200)}`);
    const data = await resp.json();
    let text = data.content[0].text.trim();
    if (text.startsWith("```")) text = text.replace(/^```(json)?\n?/,"").replace(/\n?```$/,"");
    const draft = JSON.parse(text);
    console.log(`  parsed: ${draft.quiz_questions.length} quiz, ${draft.practice_items.length} practice`);

    const { data: unit, error: uErr } = await supabase.from("units").insert({
      parent_type: "cefr_level",
      parent_id: b2Id,
      title_i18n: draft.title_i18n,
      concept_topic: spec.topic,
      concept_topic_desc: spec.desc,
      order_index: spec.order,
      estimated_duration_min: draft.estimated_duration_min,
      xp_reward: draft.xp_reward,
      language: "en",
      sources: [{ name: "Cambridge English Empower Upper-Intermediate (2nd ed.) - contents outline" }],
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
  } catch (err) {
    console.error(`  ✗ FAILED: ${err.message.slice(0,300)}`);
  }
}
