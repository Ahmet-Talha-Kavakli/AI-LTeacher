// =============================================================================
// One-off migration: rewrite every unit_quiz_questions.explanation_i18n so it
// focuses ONLY on why the correct answer is correct.
//
// Old explanations often compared the correct answer to a specific distractor
// ("'Good afternoon' is used ... 'Good morning' is only used ..."). That felt
// arbitrary because the user might have picked a DIFFERENT distractor entirely.
//
// New rule (founder decision):
//   - Explanation always describes the correct answer, never mentions distractors.
//   - Same content whether the learner got it right or wrong; frame differs
//     (green ✓ / red ! badges are already handled by the mobile UI).
//   - Bilingual: en (prominent) + tr (safety net) — no other languages.
//
// Idempotent: skip rows whose explanation_i18n already contains neither an
// en-name of a distractor nor a tr-name; heuristic below.
//
// Run:  pnpm --filter web tsx scripts/regenerate-quiz-explanations.ts
// =============================================================================

import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { generateObject } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

const MODEL = anthropic("claude-opus-4-7");

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const Explanation = z.object({
  en: z.string().min(20).max(300),
  tr: z.string().min(20).max(300),
});

const SYSTEM_PROMPT = `You rewrite quiz-question explanations for the Suno language-learning app.

## The one rule

An explanation MUST focus solely on why the CORRECT answer is correct.
- NEVER mention any other option by name or content.
- NEVER use phrases like "the other option is wrong because", "'X' is not used", etc.
- The user may have selected any of the wrong choices — your explanation must be equally useful regardless of which one they picked.
- Explain the underlying rule / usage / meaning that makes the correct answer right.

## Output

Return { en, tr } — same idea, two languages.
- en: 1-2 sentences, natural spoken English, teacher tone.
- tr: 1-2 sentences, natural Turkish, warm tone, address user with "sen".
- Do NOT translate word-for-word between en and tr — write each naturally in its language.

Both must be self-contained and understandable without the question shown.`;

type QuizRow = {
  id: string;
  question_i18n: { en?: string; tr?: string };
  choices: Array<{ target: string; i18n?: { en?: string; tr?: string } }>;
  correct_index: number;
  explanation_i18n: { en?: string; tr?: string };
};

function buildUserPrompt(row: QuizRow): string {
  const correct = row.choices[row.correct_index];
  const correctText = correct?.i18n?.en ?? correct?.target ?? "?";
  const question = row.question_i18n?.en ?? "";
  const existing = row.explanation_i18n?.en ?? "";
  return `Question: ${question}
Correct answer: ${correctText}

The existing explanation (which may or may not follow the new rule):
"""
${existing}
"""

Rewrite the explanation focusing only on why "${correctText}" is the right answer. Do not mention any other choice. Return { en, tr }.`;
}

// Heuristic: does the explanation reference any OTHER choice than the correct one?
function mentionsDistractor(row: QuizRow): boolean {
  const others = row.choices
    .filter((_, i) => i !== row.correct_index)
    .flatMap((c) => [c.target, c.i18n?.en ?? "", c.i18n?.tr ?? ""])
    .filter((s) => s && s.trim().length >= 3);
  const haystack = `${row.explanation_i18n?.en ?? ""} ${row.explanation_i18n?.tr ?? ""}`.toLowerCase();
  return others.some((needle) => {
    const n = needle.trim().replace(/[.?!]$/, "").toLowerCase();
    return n.length >= 3 && haystack.includes(n);
  });
}

async function main() {
  console.log("Suno — quiz explanation refocus (correct-answer only)");
  console.log("=====================================================");

  const { data: rows, error } = await supabase
    .from("unit_quiz_questions")
    .select("id, question_i18n, choices, correct_index, explanation_i18n");
  if (error) {
    console.error("fetch failed:", error.message);
    process.exit(1);
  }

  const total = rows?.length ?? 0;
  console.log(`Fetched ${total} questions.\n`);

  let touched = 0;
  let skipped = 0;
  const failures: Array<{ id: string; err: string }> = [];

  for (const raw of rows ?? []) {
    const row = raw as QuizRow;
    if (!mentionsDistractor(row)) {
      skipped++;
      continue;
    }
    try {
      const { object } = await generateObject({
        model: MODEL,
        schema: Explanation,
        system: SYSTEM_PROMPT,
        prompt: buildUserPrompt(row),
        providerOptions: {
          anthropic: { cacheControl: { type: "ephemeral" } },
        },
      });
      const { error: upErr } = await supabase
        .from("unit_quiz_questions")
        .update({ explanation_i18n: object })
        .eq("id", row.id);
      if (upErr) throw upErr;
      touched++;
      console.log(`  ✓ ${row.id.slice(0, 8)} — refocused`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failures.push({ id: row.id, err: msg });
      console.error(`  ✗ ${row.id.slice(0, 8)} — ${msg}`);
    }
  }

  console.log("");
  console.log("=====================================================");
  console.log(`Refocused: ${touched} · Skipped (already clean): ${skipped} · Failed: ${failures.length}`);
  if (failures.length) {
    for (const f of failures) console.log(`  - ${f.id}: ${f.err}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
