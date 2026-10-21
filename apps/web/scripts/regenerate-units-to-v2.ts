// =============================================================================
// One-off migration: regenerate all existing unit_variants.concept_body from
// v1 markdown-string sections → v2 block-based schema.
//
// V2 introduces: hero_emoji, eyebrow, key_takeaway, sections[].blocks[] with
// discriminated block types (paragraph, callout, pull_quote, pair). Enables
// editorial-magazine rendering on mobile (colored callouts, side-by-side
// Formal/Informal cards, big pull-quotes).
//
// Idempotent: each unit's concept_body is rewritten; unit_concepts_i18n cache
// rows are truncated for the affected variants so they render fresh on next
// mobile fetch. Unit IDs, quiz questions, practice items, and user progress
// are NOT touched.
//
// Run:
//   pnpm --filter web tsx scripts/regenerate-units-to-v2.ts
//
// Cost: ~6 Opus calls, first ~ $0.35, cached ~ $0.15 each → ~$1.50 total.
// =============================================================================

import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { generateObject } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MODEL = anthropic("claude-opus-4-7");
const DRAFT_DIR = join(process.cwd(), "content-drafts-v2");

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// -----------------------------------------------------------------------------
// v2 Zod schema (must mirror packages/shared/src/curriculum.ts)
// -----------------------------------------------------------------------------

const ParagraphBlock = z.object({
  type: z.literal("paragraph"),
  body: z.string().min(20).max(1200),
});

const CalloutBlock = z.object({
  type: z.literal("callout"),
  flavor: z.enum(["tip", "warning", "insight", "note"]),
  title: z.string().max(60).optional(),
  body: z.string().min(20).max(600),
});

const PullQuoteBlock = z.object({
  type: z.literal("pull_quote"),
  body: z.string().min(20).max(280),
  attribution: z.string().max(60).optional(),
});

const PairBlock = z.object({
  type: z.literal("pair"),
  formal: z.object({
    label: z.string().min(2).max(30),
    icon: z.string().max(4).optional(), // single emoji
    items: z.array(z.string().min(1).max(120)).min(1).max(6),
  }),
  informal: z.object({
    label: z.string().min(2).max(30),
    icon: z.string().max(4).optional(),
    items: z.array(z.string().min(1).max(120)).min(1).max(6),
  }),
});

const ConceptBlock = z.discriminatedUnion("type", [
  ParagraphBlock,
  CalloutBlock,
  PullQuoteBlock,
  PairBlock,
]);

const ConceptSection = z.object({
  // Bilingual heading REQUIRED — both target (en) and native (tr) shown together on mobile
  heading_i18n: z.object({
    en: z.string().min(2).max(60),
    tr: z.string().min(2).max(60),
  }),
  icon: z.string().max(4).optional(), // decorative emoji for section header
  blocks: z.array(ConceptBlock).min(1).max(6),
});

const ConceptExample = z.object({
  target: z.string().min(3).max(140),
  translation_i18n: z
    .object({
      tr: z.string().min(2).max(160), // Turkish translation — required for beginner support
    })
    .and(z.record(z.string(), z.string())),
  translation_slot: z.boolean().default(true),
  audio_hint: z.string().max(60).optional(),
  // When examples come in dialogue pairs, alternate A / B so mobile renders
  // them as chat bubbles (A left, B right). Single-voice examples: omit.
  speaker: z.enum(["A", "B"]).optional(),
  speaker_name: z.string().min(2).max(30).optional(),
});

const ConceptBodyV2 = z.object({
  schema_version: z.literal(2),
  hero_emoji: z.string().min(1).max(6),
  intro: z.string().min(60).max(500), // Turkish (learner reads native language)
  // Bilingual key takeaway REQUIRED — English shown prominent, Turkish underneath
  key_takeaway_i18n: z.object({
    en: z.string().min(20).max(280),
    tr: z.string().min(20).max(280),
  }),
  sections: z.array(ConceptSection).min(2).max(4),
  examples: z.array(ConceptExample).min(3).max(6),
});

type ConceptBodyV2 = z.infer<typeof ConceptBodyV2>;

// -----------------------------------------------------------------------------
// Prompt
// -----------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are an expert curriculum designer for the Suno language-learning app.
You produce JSON drafts of unit concept bodies in the v2 block schema.

## Design philosophy — read this carefully

Suno's users are BEGINNERS learning English. They see the target-language
(English) text as the star of every screen; the native-language (Turkish)
text is the translator's whisper underneath.

**Golden rule #1: NEVER mix languages inside a single sentence or paragraph.**
Wrong: "İngilizcede selamlaşmanın anahtarı doğru registeri seçmek: arkadaşlara *Hi*, patronuna *Hello*."
Right (option A): use a 'pair' block to show formal/informal English phrases separately from the Turkish explanation.
Right (option B): write two sibling sentences — one purely Turkish, one purely English.

**Golden rule #2: every human-facing heading is BILINGUAL.**
heading_i18n MUST include BOTH en and tr keys. On mobile the English label is
displayed big and prominent; the Turkish is a small subtitle underneath.

**Golden rule #3: the "key_takeaway" is also bilingual.**
key_takeaway_i18n MUST include both en and tr. The English version is the
learner's memorized fact ("Use *Hi* with friends, *Good morning* at work.").
The Turkish is a natural translation of the same idea.

## Output shape (STRICT)

{
  "schema_version": 2,
  "hero_emoji": "👋",                    // 1 emoji, thematic
  "intro": "…",                          // 2-3 sentence Turkish intro
  "key_takeaway_i18n": {                 // BOTH REQUIRED
    "en": "The one thing to remember, in English",
    "tr": "Aynı fikrin Türkçesi"
  },
  "sections": [
    {
      "heading_i18n": { "en": "Saying Hello", "tr": "Selamlaşma" },  // BOTH REQUIRED
      "icon": "👋",
      "blocks": [ ... ]
    },
    ...
  ],
  "examples": [ { target, translation_i18n, translation_slot, audio_hint? }, ... ]
}

## Section rules
- 2 to 4 sections. Each has heading_i18n (BOTH en and tr) + decorative emoji + 1 to 6 blocks.
- heading_i18n.en: 2-4 word English label (e.g. "Saying Hello", "Introducing Yourself")
- heading_i18n.tr: natural Turkish translation (e.g. "Selamlaşma", "Kendini Tanıtma")
- icon: 1 emoji thematically fitting the section

## Block types (choose the right one for each idea)

**paragraph** — narrative body text. Use markdown-lite: **bold**, *italic*, \`code\`.
  { type: "paragraph", body: "..." }

**callout** — highlighted mini-box for tips/warnings/insights.
  flavor: "tip" (💡 sky-blue), "warning" (⚠️ amber), "insight" (✨ coral), "note" (📝 neutral)
  { type: "callout", flavor: "tip", title?: "İpucu", body: "..." }

**pull_quote** — big serif italic quote, the single most memorable rule/insight.
  { type: "pull_quote", body: "..." }
  Use SPARINGLY — max 1 per section, only when the line truly stands alone.

**pair** — SIDE-BY-SIDE Formal vs Informal comparison (or any two-category split).
  Perfect for: formal/informal register, US/UK English, past/present, singular/plural.
  {
    type: "pair",
    formal:   { label: "Formal",   icon: "🎩", items: ["Hello", "Good morning", "Good evening"] },
    informal: { label: "Informal", icon: "👕", items: ["Hi", "Hey", "What's up"] }
  }
  Use whenever the concept naturally splits in two — it's the visual highlight of the page.

## Content quality
- Target language content (English phrases inside pair.items, examples.target,
  quiz choices) stays in English — never translated.
- Prose (intro, paragraph bodies, callout bodies, pull quotes) is PURE TURKISH.
  NO English words embedded in Turkish sentences. Ever.
  - If you need to talk about the English word "Hello", either:
    (a) put it in a 'pair' block as a distinct list item, or
    (b) put it in an example, or
    (c) rewrite the explanation without naming a specific English word.
- Warm, direct tone. Address learner as "sen" (informal). NOT overly academic.
- Prefer contractions in English target text ("I'm", "you're", "don't") for casual scenarios.
- Every example sentence should be self-contained and reusable by the learner.

## Example translations (CRITICAL for beginners)
- Every example MUST include translation_i18n with at least a Turkish (tr) translation.
- The Turkish translation should feel natural, not a word-for-word calque. For "Hey, how's it going?" write "Selam, nasıl gidiyor?" not "Selam, o nasıl gidiyor?".
- Users are BEGINNERS learning English — they cannot decode "How are you?" on their own; the Turkish subtitle is what teaches them.

## Conversation examples (STRICT)

For V1 topics (greetings, small talk, cafe, making plans, feelings, canceling
plans — every concept in the current pipeline), ALL examples together form
ONE coherent dialogue between the SAME TWO characters:

- Speaker A — same first name across all A turns of this unit
- Speaker B — same first name across all B turns of this unit
- Pick natural, easy-to-pronounce names (Alex, Sam, Chris, Emma, Ben, Lily...).
- Strict A → B → A → B alternation. 4–6 examples = 2–3 exchange pairs.
- The whole set should read like a plausible short conversation between the two.

Format:
  { target: "Hey! How's it going?",     speaker: "A", speaker_name: "Alex" }
  { target: "Pretty good, you?",         speaker: "B", speaker_name: "Sam"  }
  { target: "Any plans for the weekend?", speaker: "A", speaker_name: "Alex" }
  { target: "Just relaxing at home.",    speaker: "B", speaker_name: "Sam"  }

FORBIDDEN patterns:
  ✗ Introducing a third character mid-conversation (Ms. Garcia after Alex/Sam)
  ✗ A monologue example thrown in the middle of a dialogue
  ✗ Two consecutive A or B turns (must alternate)
  ✗ Different speaker_name for A across examples (Alex sometimes, Chris other times)
  ✗ speaker on some examples but omitted on others

If the concept truly cannot be a conversation (rare — e.g. pure grammar drill
of "past simple sentences"), omit speaker on ALL examples uniformly. Otherwise
every example gets speaker + speaker_name.

Register variation (formal/informal) is handled by the 'pair' block in
sections. The dialogue examples themselves stay in ONE consistent register
(usually informal peer-level, since that's what beginners encounter most).

Mobile renders A on LEFT (coral bubble), B on RIGHT (sage green bubble) as
alternating chat bubbles — mismatched turns break the visual flow.

## Language purity self-check before you output
Read each paragraph, callout body, and intro sentence you wrote. If you find ANY
English word (including \`*Hi*\`, "Hello", or capitalized English phrases) inside
Turkish prose, RESTRUCTURE it. Move the English phrase into a 'pair' block or
an 'example' or a callout title. Then rewrite the Turkish sentence without it.

## No JSON fences
Output raw JSON only. No \`\`\`json wrapping.`;

function buildUserPrompt(row: UnitRow, variant: VariantRow): string {
  return `Regenerate this existing unit's concept_body in the v2 block schema.

Unit:
  title (English): ${extractLangValue(row.title_i18n, "en")}
  title (Turkish): ${extractLangValue(row.title_i18n, "tr")}
  concept_topic: ${row.concept_topic}
  desc: ${row.concept_topic_desc}
  parent: ${row.parent_type} / ${row.parent_code ?? "unknown"}

Variant: ${variant.variant_type}
  target duration: ${variant.concept_duration_min} min
  target example count: ${variant.example_count}

Existing v1 concept_body (for reference — reuse what's good, restructure into blocks):
${JSON.stringify(variant.concept_body, null, 2)}

Produce the v2 JSON now. Enrich with at least one 'pair' block if the concept naturally splits (formal/informal, past/present, one-thing/other-thing). Add a 'pull_quote' or 'callout' where a rule stands out. Reuse the example sentences and audio hints as much as possible.`;
}

// -----------------------------------------------------------------------------
// Types + helpers
// -----------------------------------------------------------------------------

type UnitRow = {
  id: string;
  parent_type: "scenario_pack" | "cefr_level";
  parent_id: string;
  parent_code?: string;
  title_i18n: Record<string, string>;
  concept_topic: string;
  concept_topic_desc: string | null;
};

type VariantRow = {
  id: string;
  unit_id: string;
  variant_type: "sprint" | "standard" | "mastery";
  concept_body: unknown;
  concept_duration_min: number;
  example_count: number;
};

function extractLangValue(i18n: Record<string, string> | null, lang: string): string {
  if (!i18n) return "";
  return i18n[lang] ?? i18n["en"] ?? Object.values(i18n)[0] ?? "";
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------

async function main() {
  console.log("Suno — v1 → v2 concept_body migration");
  console.log("======================================");

  mkdirSync(DRAFT_DIR, { recursive: true });

  // Fetch all active units + their variants
  const { data: units, error: unitsErr } = await supabase
    .from("units")
    .select(
      "id, parent_type, parent_id, title_i18n, concept_topic, concept_topic_desc"
    )
    .eq("is_active", true)
    .order("order_index", { ascending: true });
  if (unitsErr) {
    console.error("units fetch failed:", unitsErr.message);
    process.exit(1);
  }

  // Resolve parent codes (nice for prompt context)
  const [{ data: packs }, { data: levels }] = await Promise.all([
    supabase.from("scenario_packs").select("id, code"),
    supabase.from("cefr_levels").select("id, code"),
  ]);
  const parentCode = new Map<string, string>();
  packs?.forEach((p) => parentCode.set(p.id, p.code));
  levels?.forEach((l) => parentCode.set(l.id, l.code));

  const { data: variants, error: varErr } = await supabase
    .from("unit_variants")
    .select("id, unit_id, variant_type, concept_body, concept_duration_min, example_count");
  if (varErr) {
    console.error("variants fetch failed:", varErr.message);
    process.exit(1);
  }

  const variantsByUnit = new Map<string, VariantRow[]>();
  (variants ?? []).forEach((v) => {
    const list = variantsByUnit.get(v.unit_id) ?? [];
    list.push(v as VariantRow);
    variantsByUnit.set(v.unit_id, list);
  });

  console.log(`Found ${units?.length ?? 0} units, ${variants?.length ?? 0} variants total\n`);

  let ok = 0;
  const failures: Array<{ unit: string; step: string; err: string }> = [];

  for (const rawUnit of units ?? []) {
    const unit: UnitRow = {
      ...(rawUnit as UnitRow),
      parent_code: parentCode.get(rawUnit.parent_id),
    };
    const unitLabel = extractLangValue(unit.title_i18n as Record<string, string>, "tr") || unit.concept_topic;
    console.log(`[${unit.concept_topic}] ${unitLabel}`);

    const unitVariants = variantsByUnit.get(unit.id) ?? [];
    for (const variant of unitVariants) {
      // Idempotency: skip only when v2 AND all bilingual requirements met
      // (example translations + section heading_i18n + unit key_takeaway_i18n).
      const body = variant.concept_body as
        | {
            schema_version?: number;
            key_takeaway_i18n?: { tr?: string; en?: string };
            examples?: Array<{ translation_i18n?: { tr?: string } }>;
            sections?: Array<{ heading_i18n?: { tr?: string; en?: string } }>;
          }
        | null;
      // Skip only if fully v2 + fully bilingual + speaker labels are CONSISTENT.
      // Consistency = either every example has a speaker (dialogue unit) OR
      // no example has one (grammar-only unit). Mixed = force regenerate.
      const ex = (body?.examples ?? []) as Array<{
        speaker?: string;
        speaker_name?: string;
        translation_i18n?: { tr?: string };
      }>;
      const withSpeaker = ex.filter((e) => !!e.speaker).length;
      const consistentSpeakers = withSpeaker === 0 || withSpeaker === ex.length;
      const isFullyBilingual =
        body?.schema_version === 2 &&
        !!body.key_takeaway_i18n?.tr &&
        !!body.key_takeaway_i18n?.en &&
        ex.length > 0 &&
        ex.every((e) => !!e.translation_i18n?.tr) &&
        Array.isArray(body.sections) &&
        body.sections.every((s) => !!s.heading_i18n?.tr && !!s.heading_i18n?.en) &&
        consistentSpeakers;
      if (isFullyBilingual) {
        console.log(`  → variant "${variant.variant_type}" already fully bilingual + consistent speakers, skipping`);
        continue;
      }
      try {
        console.log(`  → regenerating variant "${variant.variant_type}"...`);
        const { object } = await generateObject({
          model: MODEL,
          schema: ConceptBodyV2,
          system: SYSTEM_PROMPT,
          prompt: buildUserPrompt(unit, variant),
          providerOptions: {
            anthropic: { cacheControl: { type: "ephemeral" } },
          },
        });

        // Draft dump for audit
        writeFileSync(
          join(DRAFT_DIR, `${unit.concept_topic}_${variant.variant_type}.json`),
          JSON.stringify(object, null, 2)
        );

        // Update DB row
        const { error: upErr } = await supabase
          .from("unit_variants")
          .update({ concept_body: object })
          .eq("id", variant.id);
        if (upErr) throw upErr;

        // Invalidate i18n cache — force fresh render on next fetch
        const { error: cacheErr } = await supabase
          .from("unit_concepts_i18n")
          .delete()
          .eq("unit_variant_id", variant.id);
        if (cacheErr) console.warn("    (i18n cache clear warn:", cacheErr.message, ")");

        console.log(`    ✓ variant updated + i18n cache cleared`);
        ok++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`    ✗ FAILED: ${msg}`);
        failures.push({ unit: unit.concept_topic, step: variant.variant_type, err: msg });
      }
    }
    console.log("");
  }

  console.log("======================================");
  console.log(`Özet: ${ok} variant regenerate edildi.`);
  if (failures.length > 0) {
    console.log("");
    console.log("Başarısızlıklar:");
    for (const f of failures) {
      console.log(`  - ${f.unit} @ ${f.step}: ${f.err}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
