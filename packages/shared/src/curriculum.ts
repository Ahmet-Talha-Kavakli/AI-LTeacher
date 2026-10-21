import { z } from "zod";

// =============================================================================
// Two-track curriculum types
// Mirror of supabase/migrations/20260709000001_two_track_curriculum.sql enums
// and jsonb payload shapes. Kept in sync manually — DB is the source of truth.
// =============================================================================

// --- Enums ------------------------------------------------------------------

export const TrackCode = z.enum(["hedef", "akademi"]);
export type TrackCode = z.infer<typeof TrackCode>;

export const ScenarioPackCode = z.enum([
  "profesyonel",
  "yolcu",
  "sokak_dili",
  "sinav_hazirlik",
]);
export type ScenarioPackCode = z.infer<typeof ScenarioPackCode>;

export const UnitVariantType = z.enum(["sprint", "standard", "mastery"]);
export type UnitVariantType = z.infer<typeof UnitVariantType>;

export const PracticeItemType = z.enum([
  "drill",
  "conversation_role",
  "reading_task",
  "writing_task",
  "listening",
]);
export type PracticeItemType = z.infer<typeof PracticeItemType>;

export const MotivationAnswer = z.enum([
  "is",
  "sinav",
  "seyahat",
  "yurtdisi",
  "gunluk",
  "medya",
  "komple",
]);
export type MotivationAnswer = z.infer<typeof MotivationAnswer>;

export const ParentTypeKind = z.enum(["scenario_pack", "cefr_level"]);
export type ParentTypeKind = z.infer<typeof ParentTypeKind>;

export const UnitProgressStatus = z.enum([
  "locked",
  "available",
  "concept_done",
  "quiz_passed",
  "completed",
]);
export type UnitProgressStatus = z.infer<typeof UnitProgressStatus>;

// --- i18n payloads ----------------------------------------------------------
// Frontend'de source language'e göre lookup için helper tipler.
// title_i18n / description_i18n gibi jsonb kolonlarında bu şekil bekleniyor.

export const I18nText = z.record(z.string(), z.string());
export type I18nText = z.infer<typeof I18nText>;

// --- Concept body (unit_variants.concept_body) ------------------------------
// V2 block-based schema — richer editorial rendering.
//
// A section holds an ordered list of "blocks". Each block is a discriminated
// union with type field. Frontend renders each type with a distinct visual
// treatment (callout, side-by-side pair, pull-quote, etc.).

export const ConceptExample = z.object({
  target: z.string(), // hedef dildeki cümle (İngilizce, örneğin)
  translation_i18n: z.record(z.string(), z.string()).optional(), // {tr, es, ar, ...} — native language subtitle
  translation_slot: z.boolean().default(false),
  audio_hint: z.string().optional(), // "friendly, casual" — voice tutor rendering hint
  // Speaker identity for conversation-style examples. When set, mobile renders
  // the example as a chat bubble aligned by speaker. Omit for single-voice examples.
  speaker: z.enum(["A", "B"]).optional(),
  speaker_name: z.string().optional(), // "Alex", "Ms. Garcia" — display label
});
export type ConceptExample = z.infer<typeof ConceptExample>;

// Individual block types
export const ParagraphBlock = z.object({
  type: z.literal("paragraph"),
  body: z.string(), // markdown-lite: **bold**, *italic*, `code`
});

export const CalloutBlock = z.object({
  type: z.literal("callout"),
  flavor: z.enum(["tip", "warning", "insight", "note"]),
  title: z.string().optional(),
  body: z.string(),
});

export const PullQuoteBlock = z.object({
  type: z.literal("pull_quote"),
  body: z.string(),
  attribution: z.string().optional(),
});

export const PairBlock = z.object({
  type: z.literal("pair"),
  formal: z.object({
    label: z.string(), // "Formal" or localized
    icon: z.string().optional(), // emoji or SF Symbol name
    items: z.array(z.string()),
  }),
  informal: z.object({
    label: z.string(),
    icon: z.string().optional(),
    items: z.array(z.string()),
  }),
});

// A block is any of the above (discriminated union on `type`)
export const ConceptBlock = z.discriminatedUnion("type", [
  ParagraphBlock,
  CalloutBlock,
  PullQuoteBlock,
  PairBlock,
]);
export type ConceptBlock = z.infer<typeof ConceptBlock>;

export const ConceptSection = z.object({
  // Bilingual heading — target language (typically en) shown big, native (typically tr) shown small underneath.
  // heading_i18n is REQUIRED; legacy `heading` kept for backward-compat with pre-bilingual units.
  heading_i18n: z.record(z.string(), z.string()).optional(),
  heading: z.string().optional(),
  icon: z.string().optional(), // emoji or SF Symbol name for section header
  blocks: z.array(ConceptBlock),
});
export type ConceptSection = z.infer<typeof ConceptSection>;

// V2 concept body — new units use this shape.
export const ConceptBody = z.object({
  schema_version: z.literal(2).default(2),
  hero_emoji: z.string().optional(), // decorative emoji for the unit hero
  eyebrow: z.string().optional(), // legacy — used only if key_takeaway_i18n is missing
  intro: z.string(),
  // Legacy single-language key_takeaway. New content uses key_takeaway_i18n.
  key_takeaway: z.string().optional(),
  // Bilingual key takeaway — one sentence in each language. Both shown together.
  key_takeaway_i18n: z.record(z.string(), z.string()).optional(),
  sections: z.array(ConceptSection),
  examples: z.array(ConceptExample),
});
export type ConceptBody = z.infer<typeof ConceptBody>;

// V1 (legacy) shape — kept for backward-compat renderers.
// New units are v2. Frontend can up-convert v1 → v2 by wrapping section body
// as a single paragraph block.
export const ConceptBodyV1 = z.object({
  intro: z.string(),
  sections: z.array(z.object({ heading: z.string(), body: z.string() })),
  examples: z.array(ConceptExample),
});
export type ConceptBodyV1 = z.infer<typeof ConceptBodyV1>;

// --- Practice payloads (unit_practice_items.payload) ------------------------

export const DrillPayload = z.object({
  prompts: z.array(
    z.object({
      stem: z.string(),
      expected_response: z.string(),
      hint: z.string().optional(),
    })
  ),
});
export type DrillPayload = z.infer<typeof DrillPayload>;

export const ConversationRolePayload = z.object({
  scenario: z.string(),
  user_role: z.string(),
  ai_role: z.string(),
  opening_line: z.string(),
  voice_agent_id: z.string().optional(), // ElevenLabs agent id override
  max_duration_seconds: z.number().int().positive().default(600),
});
export type ConversationRolePayload = z.infer<typeof ConversationRolePayload>;

export const ReadingTaskPayload = z.object({
  passage_source: z.string(), // URL or ref
  passage_text: z.string(),
  difficulty: z.string(),
  questions: z.array(
    z.object({
      question: z.string(),
      choices: z.array(z.string()),
      correct_index: z.number().int().min(0).max(9),
      explanation: z.string(),
    })
  ),
});
export type ReadingTaskPayload = z.infer<typeof ReadingTaskPayload>;

export const WritingTaskPayload = z.object({
  prompt: z.string(),
  target_word_count: z.number().int().positive(),
  rubric: z.array(z.string()), // AI eval için kriter listesi
  time_limit_min: z.number().int().positive().optional(),
});
export type WritingTaskPayload = z.infer<typeof WritingTaskPayload>;

export const ListeningPayload = z.object({
  audio_url: z.string(),
  transcript: z.string(),
  questions: z.array(
    z.object({
      question: z.string(),
      choices: z.array(z.string()),
      correct_index: z.number().int().min(0).max(9),
    })
  ),
});
export type ListeningPayload = z.infer<typeof ListeningPayload>;

// --- Table row shapes -------------------------------------------------------
// Backend'de select sorgusu sonrası bu şekiller beklenir.

export const Track = z.object({
  id: z.string().uuid(),
  code: TrackCode,
  title_i18n: I18nText,
  description_i18n: I18nText,
});
export type Track = z.infer<typeof Track>;

export const ScenarioPack = z.object({
  id: z.string().uuid(),
  code: ScenarioPackCode,
  title_i18n: I18nText,
  description_i18n: I18nText,
  target_duration_weeks: z.number().int().positive(),
  recommended_for_motivations: z.array(MotivationAnswer),
  order_index: z.number().int().nonnegative(),
  is_active: z.boolean(),
});
export type ScenarioPack = z.infer<typeof ScenarioPack>;

export const CefrLevelRow = z.object({
  id: z.string().uuid(),
  code: z.string(), // A1..C1
  title_i18n: I18nText,
  description_i18n: I18nText,
  unit_count_target: z.number().int().positive(),
  cumulative_hours_estimate: z.number().int().positive(),
  order_index: z.number().int().nonnegative(),
  recommended_for_motivations: z.array(MotivationAnswer),
  is_active: z.boolean(),
});
export type CefrLevelRow = z.infer<typeof CefrLevelRow>;

export const Unit = z.object({
  id: z.string().uuid(),
  parent_type: ParentTypeKind,
  parent_id: z.string().uuid(),
  title_i18n: I18nText,
  concept_topic: z.string(),
  concept_topic_desc: z.string().nullable().optional(),
  order_index: z.number().int().nonnegative(),
  estimated_duration_min: z.number().int().positive(),
  xp_reward: z.number().int().nonnegative(),
  language: z.string(), // language_code
  is_active: z.boolean(),
  sources: z.array(z.object({ name: z.string(), url: z.string().optional() })).nullable().optional(),
});
export type Unit = z.infer<typeof Unit>;

export const UnitVariant = z.object({
  id: z.string().uuid(),
  unit_id: z.string().uuid(),
  variant_type: UnitVariantType,
  concept_body: ConceptBody,
  concept_duration_min: z.number().int().positive(),
  example_count: z.number().int().nonnegative(),
});
export type UnitVariant = z.infer<typeof UnitVariant>;

// --- API contracts ----------------------------------------------------------
// Bu endpointler Batch C/D'de yazılacak, tipleri şimdiden export ediyoruz.

export const FinalizeOnboardingRequest = z.object({
  language: z.string(), // learning target language
  motivation: MotivationAnswer,
  placement_level: z.string().optional(), // A1..C1 if placement completed
  selected_pack_type: ParentTypeKind, // "scenario_pack" | "cefr_level"
  selected_pack_id: z.string().uuid(),
});
export type FinalizeOnboardingRequest = z.infer<typeof FinalizeOnboardingRequest>;

export const FinalizeOnboardingResponse = z.object({
  recommended_pack_id: z.string().uuid(),
  selected_pack_id: z.string().uuid(),
  first_unit_id: z.string().uuid().nullable(), // welcome unit, if content seeded
});
export type FinalizeOnboardingResponse = z.infer<typeof FinalizeOnboardingResponse>;

export const UnitContentRequest = z.object({
  unit_id: z.string().uuid(),
  variant: UnitVariantType,
  source_language: z.string(), // ISO code — e.g. "tr", "es", "ar"
});
export type UnitContentRequest = z.infer<typeof UnitContentRequest>;

export const UnitContentResponse = z.object({
  unit: Unit,
  variant: UnitVariant,
  rendered_body: ConceptBody, // source-language rendered
  cache_hit: z.boolean(),
  quiz_available: z.boolean(),
  practice_item_count: z.number().int().nonnegative(),
});
export type UnitContentResponse = z.infer<typeof UnitContentResponse>;
