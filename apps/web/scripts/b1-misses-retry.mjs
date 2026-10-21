// Retry B1 unit 10 (Values) + B1+ unit 2 (Modern Life, DB order 14).
// Uses raw Anthropic HTTP + manual JSON parse to bypass Zod tool-call issues.

import fs from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const env = await fs.readFile("/Users/talha/Desktop/AI-LTeacher/apps/web/.env.local", "utf8");
const readVar = (n) => {
  const line = env.split("\n").find((l) => l.startsWith(`${n}=`));
  return line ? line.slice(n.length + 1).trim() : "";
};

const KEY = readVar("ANTHROPIC_API_KEY");
const supabase = createClient(
  readVar("NEXT_PUBLIC_SUPABASE_URL"),
  readVar("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const { data: levels } = await supabase.from("cefr_levels").select("id,code");
const b1Id = levels.find((l) => l.code === "B1").id;

function systemFor(cefr) {
  return `You are Suno's ${cefr}-level curriculum designer. Return ONLY raw JSON matching the given shape. No prose, no markdown fences.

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

Quiz integrity: NEVER put the correct answer verbatim in question_i18n. All 4 choices distinct and non-empty.`;
}

const SPECS = [
  {
    order: 10,
    topic: "values",
    cefr: "B1",
    desc: `Cambridge Empower B1 Unit 10: "Values".
- Grammar: second conditional (would/could + base); quantifiers (much, many, a lot of, a few, a little); too/not enough
- Vocabulary: multi-word verbs (give up, put off, take on, look into); noun formation (agreement, decision, education)
- Everyday English: returning goods, making complaints ("I'd like to return this", "I'm afraid it doesn't work")
- Writing: formal apology/complaint email`,
    prompt: `Design B1 Cambridge Unit 10: "Values" — second conditional, quantifiers, too/not enough. Multi-word verbs + noun formation vocab. Everyday English: returning goods + complaints. Writing outcome: formal complaint email. Return the JSON now.`,
  },
  {
    order: 14,
    topic: "modern_life",
    cefr: "B1",
    desc: `Cambridge Empower B1+ Unit 2 (DB order 14): "Modern Life".
- Grammar: present perfect simple vs past simple; present perfect continuous
- Vocabulary: work and training (apply, apprenticeship, promotion, deadline); technology (upgrade, sync, backup, streaming)
- Everyday English: making and responding to suggestions ("Why don't we...?", "That's a great idea", "I'm not sure about that")
- Writing: email giving news`,
    prompt: `Design B1+ (DB order 14) Cambridge Unit "Modern Life" — present perfect simple vs past simple, present perfect continuous. Work/training + technology vocab. Everyday English: suggestions + responses. Writing outcome: email giving news. Return the JSON now.`,
  },
];

async function callOpus(cefr, userPrompt) {
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-opus-4-7",
      max_tokens: 8000,
      system: systemFor(cefr),
      messages: [{ role: "user", content: userPrompt }],
    }),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();
  let text = data.content[0].text.trim();
  if (text.startsWith("```")) text = text.replace(/^```(json)?\n?/, "").replace(/\n?```$/, "");
  return JSON.parse(text);
}

for (const spec of SPECS) {
  console.log(`\n[akademi_b1_${String(spec.order).padStart(2, "0")}_${spec.topic}]`);
  try {
    const draft = await callOpus(spec.cefr, spec.prompt);
    console.log(`  parsed: ${draft.quiz_questions.length} quiz, ${draft.practice_items.length} practice`);

    const { data: unit, error: uErr } = await supabase
      .from("units")
      .insert({
        parent_type: "cefr_level",
        parent_id: b1Id,
        title_i18n: draft.title_i18n,
        concept_topic: spec.topic,
        concept_topic_desc: spec.desc,
        order_index: spec.order,
        estimated_duration_min: draft.estimated_duration_min,
        xp_reward: draft.xp_reward,
        language: "en",
        sources: [{ name: "Cambridge English Empower B1/B1+ (2nd ed.) - contents outline" }],
      })
      .select("id")
      .single();
    if (uErr) throw uErr;

    await supabase.from("unit_variants").insert({
      unit_id: unit.id,
      variant_type: "standard",
      concept_body: draft.concept_body,
      concept_duration_min: draft.concept_duration_min,
      example_count: draft.example_count,
    });
    await supabase.from("unit_quiz_questions").insert(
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
    await supabase.from("unit_practice_items").insert(
      draft.practice_items.map((p, i) => ({
        unit_id: unit.id,
        item_type: p.item_type,
        payload: p.payload,
        required_tier: p.required_tier ?? "free",
        order_index: i,
      }))
    );
    console.log(`  ✓ inserted ${unit.id}`);
  } catch (err) {
    console.error(`  ✗ FAILED: ${err.message.slice(0, 200)}`);
  }
}
