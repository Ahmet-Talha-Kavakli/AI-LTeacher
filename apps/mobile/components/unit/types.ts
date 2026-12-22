// Unit player payload types (block-based v2 + v1 backward-compat)

export type Example = {
  target: string;
  translation_i18n?: Record<string, string>;
  translation_slot: boolean;
  audio_hint?: string;
  speaker?: "A" | "B";
  speaker_name?: string;
};

// V2 block types
export type ParagraphBlock = { type: "paragraph"; body: string };
export type CalloutBlock = {
  type: "callout";
  flavor: "tip" | "warning" | "insight" | "note";
  title?: string;
  body: string;
};
export type PullQuoteBlock = { type: "pull_quote"; body: string; attribution?: string };
export type PairBlock = {
  type: "pair";
  formal: { label: string; icon?: string; items: string[] };
  informal: { label: string; icon?: string; items: string[] };
};
export type ConceptBlock = ParagraphBlock | CalloutBlock | PullQuoteBlock | PairBlock;

export type SectionV2 = {
  heading_i18n?: Record<string, string>;
  heading?: string; // legacy fallback
  icon?: string;
  blocks: ConceptBlock[];
};
export type SectionV1 = { heading: string; body: string };
export type Section = SectionV1 | SectionV2;

export type RenderedBody = {
  schema_version?: 1 | 2;
  hero_emoji?: string;
  eyebrow?: string;
  intro: string;
  key_takeaway?: string; // legacy single-lang
  key_takeaway_i18n?: Record<string, string>; // bilingual
  sections: Section[];
  examples: Example[];
};

export type UnitPayload = {
  unit: {
    id: string;
    title_i18n: Record<string, string>;
    concept_topic: string;
    estimated_duration_min: number;
    xp_reward: number;
    language: string;
  };
  variant: {
    id: string;
    variant_type: "sprint" | "standard" | "mastery";
    concept_duration_min: number;
    example_count: number;
  };
  rendered_body: RenderedBody;
  cache_hit: boolean;
  quiz_available: boolean;
  practice_item_count: number;
};

export type QuizChoice = { target: string; i18n: Record<string, string> };
export type QuizQuestion = {
  id: string;
  question_i18n: Record<string, string>;
  choices: QuizChoice[];
  correct_index: number;
  explanation_i18n: Record<string, string>;
  order_index: number;
  difficulty: "easy" | "medium" | "hard";
};

export type PracticeItem = {
  id: string;
  item_type: "drill" | "conversation_role" | "reading_task" | "writing_task" | "listening";
  payload: Record<string, unknown>;
  required_tier: "free" | "plus" | "pro";
  is_unlocked: boolean;
  order_index: number;
};

export type QuizCompletePayload = {
  passed: boolean;
  score: number;
  xp_awarded: number;
  next_unit_id: string | null;
  streak?: {
    before: number;
    after: number;
    changed: boolean;
    is_new_record: boolean;
  };
};

export type Phase = "concept" | "quiz" | "practice" | "complete";
