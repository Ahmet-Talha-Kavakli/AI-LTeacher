// One-off: fix Q4 explanation on the small_talk unit's quiz.
// The generated explanation for "Crazy weather today, ___?" claimed
// "isn't doesn't fit because there's no verb" — hand-wavy. Update to
// tighter reasoning about tag-question form.

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

// Load env from apps/web/.env.local so we get SUPABASE_SERVICE_ROLE_KEY
const envText = readFileSync("/Users/talha/Desktop/AI-LTeacher/apps/web/.env.local", "utf8");
for (const line of envText.split("\n")) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// Find the unit by concept_topic
const { data: unit, error: unitErr } = await supabase
  .from("units")
  .select("id")
  .eq("concept_topic", "small_talk")
  .maybeSingle();

if (unitErr || !unit) {
  console.error("small_talk unit not found:", unitErr?.message);
  process.exit(1);
}

// Find the question about "huh" tag
const { data: questions } = await supabase
  .from("unit_quiz_questions")
  .select("id, question_i18n")
  .eq("unit_id", unit.id);

const target = questions?.find((q) => {
  const en = q.question_i18n?.en ?? "";
  return en.includes("Crazy weather today");
});

if (!target) {
  console.error("Q4 not found by prompt match; questions were:");
  for (const q of questions ?? []) console.error("  -", q.question_i18n?.en);
  process.exit(1);
}

const newExplanation = {
  tr: "'Huh?' günlük konuşmada 'değil mi?' anlamında kullanılan doğal bir tag ifadesi. 'Isn't' de tag question için doğru olurdu ama tam form 'isn't it?' olurdu — tek başına 'isn't' yeterli değil. 'Huh' ise tek başına doğal sohbet açıcısı.",
  en: "'Huh?' is the natural spoken tag meaning 'right?' — perfect for small talk. 'Isn't' alone doesn't complete a tag question; the full form would be 'isn't it?'. 'Huh' works standalone.",
  es: "'Huh?' es una coletilla natural que significa '¿verdad?' en conversación casual. 'Isn't' solo no completa una tag question — la forma completa sería 'isn't it?'. 'Huh' funciona solo.",
};

const { error: updErr } = await supabase
  .from("unit_quiz_questions")
  .update({ explanation_i18n: newExplanation })
  .eq("id", target.id);

if (updErr) {
  console.error("update failed:", updErr.message);
  process.exit(1);
}

console.log("✓ Q4 explanation updated:", target.id);
