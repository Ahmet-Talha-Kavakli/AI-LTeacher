// One-off DB cleanup: strip meta-annotations from unit_quiz_questions.choices.
//
// The initial seed prompt allowed Opus to append parenthetical labels like
// "(incorrect)", "(missing 'is')", "(ungrammatical)" to distractor choices.
// These leak the answer to the user. This script scans every choice's
// `target` field and every value in `i18n`, strips trailing parentheses
// matching known annotation patterns, and writes back.
//
// Idempotent — re-running on already-clean data is a no-op.

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const envText = readFileSync(
  "/Users/talha/Desktop/AI-LTeacher/apps/web/.env.local",
  "utf8"
);
for (const line of envText.split("\n")) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// Match a trailing parenthetical annotation. Examples caught:
//   "I name Sarah. (incorrect)"
//   "My name Sarah. (missing 'is')"
//   "Me Sarah. (ungrammatical)"
//   "Foo (wrong)"
//   "Foo (typo)"
//   "Foo. (informal)" — hmm, but "informal" could be a legit hint. Let's
//   only strip known negative markers.
const ANNOTATION_PATTERN =
  /\s*\((incorrect|wrong|missing[^)]*|ungrammatical|not\s+correct|distractor|typo|meta|note[^)]*|error|invalid)\s*[^)]*\)\s*$/i;

function clean(str) {
  if (typeof str !== "string") return str;
  const cleaned = str.replace(ANNOTATION_PATTERN, "").trim();
  return cleaned;
}

let scanned = 0;
let updated = 0;

const { data: rows, error } = await supabase
  .from("unit_quiz_questions")
  .select("id, choices");

if (error) {
  console.error("fetch failed:", error.message);
  process.exit(1);
}

for (const row of rows) {
  scanned++;
  const before = JSON.stringify(row.choices);
  const choices = row.choices.map((c) => {
    const target = clean(c.target);
    const i18n = c.i18n
      ? Object.fromEntries(Object.entries(c.i18n).map(([k, v]) => [k, clean(v)]))
      : c.i18n;
    return { ...c, target, i18n };
  });
  const after = JSON.stringify(choices);
  if (before !== after) {
    const { error: upErr } = await supabase
      .from("unit_quiz_questions")
      .update({ choices })
      .eq("id", row.id);
    if (upErr) {
      console.error(`update failed for ${row.id}:`, upErr.message);
      continue;
    }
    updated++;
    console.log(`✓ cleaned ${row.id}`);
  }
}

console.log("");
console.log(`Scanned ${scanned} questions, updated ${updated}.`);
