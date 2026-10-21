// Full audit of Cambridge-aligned cefr_level units + quiz integrity.
import fs from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const env = await fs.readFile("/Users/talha/Desktop/AI-LTeacher/apps/web/.env.local", "utf8");
const readVar = (n) => {
  const line = env.split("\n").find((l) => l.startsWith(`${n}=`));
  return line ? line.slice(n.length + 1).trim() : "";
};
const supabase = createClient(readVar("NEXT_PUBLIC_SUPABASE_URL"), readVar("SUPABASE_SERVICE_ROLE_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });

// 1. Unit count per CEFR
const { data: levels } = await supabase.from("cefr_levels").select("id,code").order("code");
const expected = { A1: 12, A2: 12, B1: 22, B2: 10, C1: 10 };

console.log("═══ CAMBRIDGE ALIGNMENT AUDIT ═══\n");
console.log("### Unit coverage per level ###");
let total = 0;
for (const lvl of levels) {
  const { data: units } = await supabase
    .from("units")
    .select("id,order_index,concept_topic")
    .eq("parent_type", "cefr_level")
    .eq("parent_id", lvl.id)
    .order("order_index");
  const exp = expected[lvl.code] ?? "?";
  const ok = units.length === exp ? "✓" : "⚠";
  console.log(`  ${ok} ${lvl.code}: ${units.length}/${exp}`);
  total += units.length;

  // gap check
  const orders = new Set(units.map((u) => u.order_index));
  for (let i = 1; i <= (expected[lvl.code] ?? 0); i++) {
    if (!orders.has(i)) console.log(`     MISSING order_index=${i}`);
  }
}
console.log(`  TOTAL: ${total} units`);

// 2. Variant + quiz + practice counts
console.log("\n### Component coverage ###");
const { data: allUnits } = await supabase
  .from("units").select("id,order_index,concept_topic")
  .eq("parent_type","cefr_level");
let missingVariant = 0, missingQuiz = 0, missingPractice = 0;
for (const u of allUnits) {
  const { count: vc } = await supabase.from("unit_variants").select("id",{count:"exact",head:true}).eq("unit_id", u.id);
  const { count: qc } = await supabase.from("unit_quiz_questions").select("id",{count:"exact",head:true}).eq("unit_id", u.id);
  const { count: pc } = await supabase.from("unit_practice_items").select("id",{count:"exact",head:true}).eq("unit_id", u.id);
  if (!vc) { console.log(`  ✗ no variant: ${u.id}`); missingVariant++; }
  if (!qc) { console.log(`  ✗ no quiz: ${u.id}`); missingQuiz++; }
  if (!pc) { console.log(`  ✗ no practice: ${u.id}`); missingPractice++; }
}
console.log(`  Missing variants: ${missingVariant}, quiz: ${missingQuiz}, practice: ${missingPractice}`);

// 3. Quiz integrity
console.log("\n### Quiz integrity (all cefr_level questions) ###");
const unitIds = allUnits.map((u) => u.id);
const { data: quizzes } = await supabase.from("unit_quiz_questions")
  .select("id,unit_id,question_i18n,choices,correct_index")
  .in("unit_id", unitIds);
console.log(`  total questions: ${quizzes.length}`);

let empty = 0, dup = 0, leak = 0, badCount = 0, outOfRange = 0;
const leaks = [];
for (const q of quizzes) {
  const choices = q.choices ?? [];
  if (choices.length !== 4) badCount++;
  if (q.correct_index < 0 || q.correct_index >= choices.length) outOfRange++;
  const targets = choices.map((c) => (c?.target ?? "").trim());
  if (targets.some((t) => !t)) empty++;
  if (new Set(targets.map((t) => t.toLowerCase())).size !== targets.length) dup++;

  // leak: correct target appears verbatim in prompt (any lang)
  const correctTarget = (targets[q.correct_index] ?? "").toLowerCase();
  if (correctTarget && correctTarget.length >= 4) {
    for (const [lang, prompt] of Object.entries(q.question_i18n ?? {})) {
      if ((prompt ?? "").toLowerCase().includes(correctTarget)) {
        leak++;
        leaks.push({ id: q.id, lang, correct: targets[q.correct_index], prompt: (prompt ?? "").slice(0, 100) });
        break;
      }
    }
  }
}
console.log(`  empty choices:   ${empty}`);
console.log(`  duplicate choices: ${dup}`);
console.log(`  answer-in-prompt leaks: ${leak}`);
console.log(`  bad choice count: ${badCount}`);
console.log(`  correct_index out of range: ${outOfRange}`);

if (leaks.length) {
  console.log("\n  LEAK details (first 20):");
  for (const l of leaks.slice(0, 20)) {
    console.log(`    ${l.id}  [${l.lang}]  correct='${l.correct}'  prompt='${l.prompt}'`);
  }
}

// 4. Placement pool
console.log("\n### Placement question pool ###");
const { data: pq } = await supabase.from("placement_questions").select("language,difficulty");
const byLang = {};
for (const p of pq) {
  byLang[p.language] ??= {};
  byLang[p.language][p.difficulty] = (byLang[p.language][p.difficulty] ?? 0) + 1;
}
for (const [lang, dc] of Object.entries(byLang)) {
  const parts = Object.entries(dc).sort().map(([d,n])=>`${d}:${n}`).join(" ");
  console.log(`  ${lang}: ${parts}`);
}

console.log("\n═══ AUDIT COMPLETE ═══");
