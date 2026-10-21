import { NextRequest } from "next/server";
import { z } from "zod";
import { generateObject } from "ai";
import { LIGHT_MODEL, cachedSystemMessage } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

// GET /api/units/[id]?variant=sprint|standard|mastery&source_language=tr|es|en|...
//
// Returns the full unit payload for the Unit Player:
//   - unit metadata
//   - selected variant + concept_body rendered in the user's source language
//     (from unit_concepts_i18n cache; miss → Opus render → cache write)
//   - quiz_available flag (any quiz questions for this unit?)
//   - practice_item_count (how many practice modules attached?)
//
// Route context uses the Next.js 16 typed helper — params is a Promise.

const Query = z.object({
  // variant is optional — if omitted we fall back to the first available
  // variant on the unit (sprint → standard → mastery preference order).
  variant: z.enum(["sprint", "standard", "mastery"]).optional(),
  source_language: z
    .string()
    .min(2)
    .max(5)
    .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, "expected ISO code like 'tr', 'es', 'en-US'"),
});

const RenderedConceptBody = z.object({
  intro: z.string(),
  sections: z.array(
    z.object({
      heading: z.string(),
      body: z.string(),
    })
  ),
  examples: z.array(
    z.object({
      target: z.string(),
      translation_slot: z.boolean(),
      audio_hint: z.string().optional(),
    })
  ),
});

type RenderedConceptBody = z.infer<typeof RenderedConceptBody>;

export async function GET(
  req: NextRequest,
  // Route context — Next.js 16 makes params a Promise. Type via any until the
  // repo pins next-typegen output; the runtime shape is stable.
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    return Response.json({ error: "bad_id" }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const parsed = Query.safeParse({
    variant: searchParams.get("variant") ?? undefined,
    source_language: searchParams.get("source_language") ?? undefined,
  });
  if (!parsed.success) {
    return Response.json({ error: "bad_query", details: parsed.error.format() }, { status: 400 });
  }

  const admin = supabaseAdmin();

  // 1. Fetch unit + all its variants in parallel with counts
  const [unitRes, variantsRes, quizCountRes, practiceCountRes] = await Promise.all([
    admin
      .from("units")
      .select(
        "id, parent_type, parent_id, title_i18n, concept_topic, concept_topic_desc, estimated_duration_min, xp_reward, language, sources"
      )
      .eq("id", id)
      .eq("is_active", true)
      .maybeSingle(),
    admin
      .from("unit_variants")
      .select("id, variant_type, concept_body, concept_duration_min, example_count")
      .eq("unit_id", id),
    admin.from("unit_quiz_questions").select("id", { count: "exact", head: true }).eq("unit_id", id),
    admin.from("unit_practice_items").select("id", { count: "exact", head: true }).eq("unit_id", id),
  ]);

  if (unitRes.error || !unitRes.data) {
    return Response.json({ error: "unit_not_found" }, { status: 404 });
  }
  const variants = variantsRes.data ?? [];
  if (variants.length === 0) {
    return Response.json({ error: "no_variants" }, { status: 404 });
  }

  // Select the requested variant, or fall back to preference order
  const variantPreference: Array<"sprint" | "standard" | "mastery"> = parsed.data.variant
    ? [parsed.data.variant, "sprint", "standard", "mastery"]
    : ["sprint", "standard", "mastery"];
  let variant: (typeof variants)[number] | undefined;
  for (const type of variantPreference) {
    variant = variants.find((v) => v.variant_type === type);
    if (variant) break;
  }
  if (!variant) variant = variants[0]; // last-ditch fallback

  const unit = unitRes.data;
  const variantId = variant.id as string;
  const conceptBody = variant.concept_body as RenderedConceptBody;

  // 2. i18n cache lookup — if the source_language matches the target language,
  // no render needed; return as-is.
  const isTargetLangSource = parsed.data.source_language === unit.language;

  let renderedBody: RenderedConceptBody = conceptBody;
  let cacheHit = false;

  if (!isTargetLangSource) {
    const { data: cached } = await admin
      .from("unit_concepts_i18n")
      .select("rendered_body")
      .eq("unit_variant_id", variantId)
      .eq("source_language", parsed.data.source_language)
      .maybeSingle();

    if (cached?.rendered_body) {
      renderedBody = cached.rendered_body as RenderedConceptBody;
      cacheHit = true;
    } else {
      // Cache miss → render with Opus
      const rendered = await renderConceptToSourceLanguage(
        conceptBody,
        parsed.data.source_language,
        unit.language
      );
      renderedBody = rendered;

      // Fire-and-forget cache write (don't block response)
      admin
        .from("unit_concepts_i18n")
        .insert({
          unit_variant_id: variantId,
          source_language: parsed.data.source_language,
          rendered_body: rendered,
          model_used: "claude-opus-4.7",
        })
        .then(({ error }) => {
          if (error) console.warn("i18n cache write failed:", error.message);
        });
    }
  }

  // 3. Silently mark this unit as 'available' if user has no progress row yet
  // (Idempotent — if progress exists we don't touch it.)
  admin
    .from("user_unit_progress")
    .upsert(
      {
        user_id: user.id,
        unit_id: id,
        status: "available",
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "user_id,unit_id", ignoreDuplicates: true }
    )
    .then(({ error }) => {
      if (error) console.warn("progress touch failed:", error.message);
    });

  return Response.json({
    unit: {
      id: unit.id,
      parent_type: unit.parent_type,
      parent_id: unit.parent_id,
      title_i18n: unit.title_i18n,
      concept_topic: unit.concept_topic,
      concept_topic_desc: unit.concept_topic_desc,
      estimated_duration_min: unit.estimated_duration_min,
      xp_reward: unit.xp_reward,
      language: unit.language,
      sources: unit.sources,
    },
    variant: {
      id: variantId,
      variant_type: variant.variant_type,
      concept_duration_min: variant.concept_duration_min,
      example_count: variant.example_count,
    },
    rendered_body: renderedBody,
    cache_hit: cacheHit,
    quiz_available: (quizCountRes.count ?? 0) > 0,
    practice_item_count: practiceCountRes.count ?? 0,
  });
}

// --- Opus render helper ------------------------------------------------------

const LANG_NAMES: Record<string, string> = {
  tr: "Turkish",
  es: "Spanish",
  en: "English",
  ar: "Arabic",
  fr: "French",
  de: "German",
  pt: "Portuguese",
  zh: "Chinese",
};

async function renderConceptToSourceLanguage(
  source: RenderedConceptBody,
  sourceLanguage: string,
  targetLanguage: string
): Promise<RenderedConceptBody> {
  const sourceName = LANG_NAMES[sourceLanguage] ?? sourceLanguage;
  const targetName = LANG_NAMES[targetLanguage] ?? targetLanguage;

  const system = `You are a language-learning content translator for the Suno app.

You translate lesson EXPLANATIONS (intro + section bodies + section headings) from ${targetName} into ${sourceName}, so that a ${sourceName}-speaking learner can read the explanation in their native language.

CRITICAL RULES
- DO NOT translate the "target" field of examples. Those are ${targetName} sentences the learner must practice — they stay in ${targetName} exactly as given.
- Only translate: intro, section headings, section bodies, and audio_hint fields.
- Keep markdown formatting (**bold**, *italic*, code fences) intact.
- Keep the target-language phrases quoted inside the explanation (e.g., "How's it going?") in ${targetName}, not translated. Only the surrounding explanation is in ${sourceName}.
- Preserve the exact shape of the JSON — same number of sections, same array lengths.
- Use natural, warm phrasing appropriate for a language-learning app. Not overly academic.

For Turkish specifically: address the reader as "sen" (informal), keep tone friendly.
For Spanish: use neutral Latin American Spanish (no vosotros).
For Arabic: use Modern Standard Arabic, right-to-left considerations don't affect JSON output.`;

  const { object } = await generateObject({
    model: LIGHT_MODEL,
    schema: RenderedConceptBody,
    messages: [
      cachedSystemMessage(system),
      {
        role: "user",
        content: `Translate the explanations in this concept body from ${targetName} into ${sourceName}. Return the same JSON shape.

Input:
${JSON.stringify(source, null, 2)}`,
      },
    ],
  });

  return object;
}
