// Rewrite question_i18n for 12 quiz questions where the correct English target
// leaks into the prompt. Uses Opus to re-word each prompt so the meaning is
// conveyed WITHOUT the English answer appearing verbatim.

import fs from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const env = await fs.readFile("/Users/talha/Desktop/AI-LTeacher/apps/web/.env.local", "utf8");
const readVar = (n) => {
  const line = env.split("\n").find((l) => l.startsWith(`${n}=`));
  return line ? line.slice(n.length + 1).trim() : "";
};
const KEY = readVar("ANTHROPIC_API_KEY");
const supabase = createClient(readVar("NEXT_PUBLIC_SUPABASE_URL"), readVar("SUPABASE_SERVICE_ROLE_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });

const LEAK_IDS = [
  "599523f4-58d4-4267-8dea-8074cf43a913",
  "c1b972ad-9bcd-43e4-8bd1-b3e7f11966cd",
  "36b4ead9-877c-417e-ba33-3d274320eb7b",
  "e90940be-1698-40d5-803c-cf4bdfd995c4",
  "c96dab10-3264-4dde-8a62-e66d4cfae54b",
  "184ca0cd-bb36-4633-92a9-551ae784c30e",
  "5cd4c618-6d9b-4477-a59f-5363a1af361a",
  "43591935-b397-4dad-a2b5-1ec4375e42ad",
  "047f749c-88c7-4ddc-a04a-8b0148d89e7f",
  "daee2da5-5fa0-4f21-bdc6-dff323fc4d4f",
  "206100e6-72f1-4653-bf1d-7c983f42b036",
  "f12535a3-7d63-4c22-9176-ed9ffb2bbf8d",
];

const SYSTEM = `You rewrite quiz prompts so the correct English answer does NOT appear verbatim in ANY language of the question text.

Input: an original prompt (tr, en, es) + the correct English choice.
Output: a rewritten prompt as JSON {"tr": "...", "en": "...", "es": "..."} that:
- conveys the SAME meaning / task
- describes the target in Turkish ONLY on the tr side (or describes structure/grammar generically)
- English prompt describes the grammatical task or meaning WITHOUT quoting the answer
- Spanish prompt mirrors the same treatment

Return ONLY the JSON object, no code fences.`;

for (const id of LEAK_IDS) {
  const { data: row, error: rErr } = await supabase
    .from("unit_quiz_questions")
    .select("id,question_i18n,choices,correct_index,explanation_i18n")
    .eq("id", id)
    .single();
  if (rErr) { console.error("  fetch fail", id); continue; }

  const correct = row.choices[row.correct_index]?.target ?? "";
  const originalTr = row.question_i18n?.tr ?? "";
  const originalEn = row.question_i18n?.en ?? "";
  const originalEs = row.question_i18n?.es ?? "";

  const user = `Original prompts:
- tr: ${originalTr}
- en: ${originalEn}
- es: ${originalEs}

Correct English answer (must NOT appear verbatim in any output prompt): "${correct}"

Rewrite the prompt trio now.`;

  console.log(`\n[${id}]  correct='${correct.slice(0,50)}'`);
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type":"application/json", "x-api-key":KEY, "anthropic-version":"2023-06-01" },
    body: JSON.stringify({ model:"claude-haiku-4-5", max_tokens:1000, system:SYSTEM, messages:[{role:"user",content:user}] }),
  });
  if (!resp.ok) { console.error("  HTTP", resp.status, await resp.text()); continue; }
  const data = await resp.json();
  let text = data.content[0].text.trim();
  if (text.startsWith("```")) text = text.replace(/^```(json)?\n?/,"").replace(/\n?```$/,"");
  const patch = JSON.parse(text);

  // Verify no leak in new prompts
  const correctLC = correct.toLowerCase();
  const stillLeaks = ["tr","en","es"].some((l) => (patch[l] ?? "").toLowerCase().includes(correctLC));
  if (stillLeaks) {
    console.error(`  ⚠ still leaking, skip: ${JSON.stringify(patch)}`);
    continue;
  }

  const { error: uErr } = await supabase
    .from("unit_quiz_questions")
    .update({ question_i18n: patch })
    .eq("id", id);
  if (uErr) console.error("  update fail:", uErr.message);
  else console.log(`  ✓ fixed  tr='${patch.tr.slice(0,60)}'  en='${patch.en.slice(0,60)}'`);
}

console.log("\ndone.");
