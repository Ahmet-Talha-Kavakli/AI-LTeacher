import { useEffect, useState, useMemo, useRef, Fragment } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  Animated,
  Alert,
  Text as RNText,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import i18next from "i18next";
import * as Haptics from "expo-haptics";
import { useAudioPlayer } from "expo-audio";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { DrillPlayer, type DrillPayload } from "@/components/lesson/drill-player";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { SPACING, RADIUS, TEXT, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { api } from "@/lib/api";

// ---------------- Types (block-based v2 + v1 backward-compat) ----------------

type Example = {
  target: string;
  translation_i18n?: Record<string, string>;
  translation_slot: boolean;
  audio_hint?: string;
  speaker?: "A" | "B";
  speaker_name?: string;
};

// V2 block types
type ParagraphBlock = { type: "paragraph"; body: string };
type CalloutBlock = {
  type: "callout";
  flavor: "tip" | "warning" | "insight" | "note";
  title?: string;
  body: string;
};
type PullQuoteBlock = { type: "pull_quote"; body: string; attribution?: string };
type PairBlock = {
  type: "pair";
  formal: { label: string; icon?: string; items: string[] };
  informal: { label: string; icon?: string; items: string[] };
};
type ConceptBlock = ParagraphBlock | CalloutBlock | PullQuoteBlock | PairBlock;

type SectionV2 = {
  heading_i18n?: Record<string, string>;
  heading?: string; // legacy fallback
  icon?: string;
  blocks: ConceptBlock[];
};
type SectionV1 = { heading: string; body: string };
type Section = SectionV1 | SectionV2;

type RenderedBody = {
  schema_version?: 1 | 2;
  hero_emoji?: string;
  eyebrow?: string;
  intro: string;
  key_takeaway?: string; // legacy single-lang
  key_takeaway_i18n?: Record<string, string>; // bilingual
  sections: Section[];
  examples: Example[];
};

function normalizeSection(s: Section): SectionV2 {
  if ("blocks" in s) return s;
  return {
    heading: s.heading,
    blocks: [{ type: "paragraph", body: s.body }],
  };
}

// Bilingual title helper — returns { target, native } where:
//   - target is the language being LEARNED (always English in V1) — always big
//   - native is the learner's mother tongue — always small, above, sage green
//
// The learner's native language is HARDCODED to Turkish for the Turkey market.
// This is independent of UI locale: even if the app UI is in English (e.g.
// device locale is en-US), the small Turkish label is still shown, because
// our users are Turkish learners of English regardless of their device setting.
// TODO: read profiles.native_language when multi-market support ships.
function bilingual(
  i18n: Record<string, string> | undefined,
  fallback: string | undefined,
  _sourceLang: string,
  targetLang: string = "en"
): { target: string; native: string | null } {
  const NATIVE_LANG = "tr"; // Turkey market default
  if (i18n && i18n[targetLang]) {
    const native = i18n[NATIVE_LANG] ?? null;
    const cleanNative =
      native && native.trim() !== i18n[targetLang].trim() ? native : null;
    return { target: i18n[targetLang], native: cleanNative };
  }
  if (fallback) return { target: fallback, native: null };
  return { target: "", native: null };
}

type UnitPayload = {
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

type QuizChoice = { target: string; i18n: Record<string, string> };
type QuizQuestion = {
  id: string;
  question_i18n: Record<string, string>;
  choices: QuizChoice[];
  correct_index: number;
  explanation_i18n: Record<string, string>;
  order_index: number;
  difficulty: "easy" | "medium" | "hard";
};

type PracticeItem = {
  id: string;
  item_type: "drill" | "conversation_role" | "reading_task" | "writing_task" | "listening";
  payload: Record<string, unknown>;
  required_tier: "free" | "plus" | "pro";
  is_unlocked: boolean;
  order_index: number;
};

type QuizCompletePayload = {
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

type Phase = "concept" | "quiz" | "practice" | "complete";

function localized(i18n: Record<string, string>, lang: string): string {
  return i18n[lang] ?? i18n["en"] ?? Object.values(i18n)[0] ?? "";
}

// Icons chosen for section headings by keyword. Falls back to sparkles.
function iconForSection(heading: string): string {
  const h = heading.toLowerCase();
  if (/greet|hello|hi/.test(h)) return "hand.wave.fill";
  if (/name|introduc|myself/.test(h)) return "person.text.rectangle.fill";
  if (/formal|polite/.test(h)) return "text.bubble.fill";
  if (/informal|casual|street/.test(h)) return "bubble.left.and.bubble.right.fill";
  if (/weather|weekend/.test(h)) return "cloud.sun.fill";
  if (/wrap|end|close|goodbye|bye/.test(h)) return "hand.thumbsup.fill";
  if (/feel|emot/.test(h)) return "heart.fill";
  if (/plan|arrang/.test(h)) return "calendar";
  if (/cafe|order|food/.test(h)) return "cup.and.saucer.fill";
  if (/travel|hotel|direct/.test(h)) return "airplane";
  if (/apolog|cancel|sorry/.test(h)) return "hand.raised.fill";
  return "sparkles";
}

// ---------------- Screen ----------------

export default function UnitPlayerScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { t } = useTranslation();
  const sourceLang = i18next.language || "tr";

  const [unit, setUnit] = useState<UnitPayload | null>(null);
  const [quiz, setQuiz] = useState<QuizQuestion[] | null>(null);
  const [practice, setPractice] = useState<PracticeItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [phase, setPhase] = useState<Phase>("concept");

  const [qIndex, setQIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [quizResult, setQuizResult] = useState<QuizCompletePayload | null>(null);

  // When set, a drill practice item overlays the screen full-screen. Cleared
  // once the learner closes or finishes.
  const [drillItem, setDrillItem] = useState<PracticeItem | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    api<UnitPayload>(`/api/units/${id}?source_language=${sourceLang}`)
      .then((res) => !cancelled && setUnit(res))
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [id, sourceLang]);

  useEffect(() => {
    if (phase !== "quiz" || quiz !== null || !id) return;
    api<{ questions: QuizQuestion[] }>(`/api/units/${id}/quiz`)
      .then((res) => setQuiz(res.questions))
      .catch((err) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, [phase, quiz, id]);

  useEffect(() => {
    if (phase !== "practice" || practice !== null || !id) return;
    api<{ items: PracticeItem[] }>(`/api/units/${id}/practice`)
      .then((res) => setPractice(res.items))
      .catch((err) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, [phase, practice, id]);

  const progressIndex = useMemo(() => {
    if (phase === "concept") return 0;
    if (phase === "quiz") return 1;
    return 2;
  }, [phase]);

  if (loadError && !unit) {
    return (
      <Screen>
        <View style={styles.center}>
          <IconSymbol name="exclamationmark.triangle.fill" size={48} color={theme.colors.error} />
          <Text variant="title" align="center" style={{ marginTop: SPACING.md }}>
            {t("unitPlayer.loadError")}
          </Text>
          <Text variant="caption" color="textSecondary" align="center" style={{ marginTop: SPACING.sm }}>
            {loadError}
          </Text>
        </View>
        <Button label={t("common.back")} onPress={() => router.back()} />
      </Screen>
    );
  }

  if (!unit) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
          <Text variant="caption" color="textSecondary" style={{ marginTop: SPACING.md }}>
            {t("unitPlayer.loading")}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ProgressBar index={progressIndex} theme={theme} t={t} />

      {phase === "concept" && (
        <ConceptView
          titleI18n={unit.unit.title_i18n}
          rendered={unit.rendered_body}
          xpReward={unit.unit.xp_reward}
          durationMin={unit.variant.concept_duration_min}
          sourceLang={sourceLang}
          targetLang={unit.unit.language || "en"}
          onDone={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setPhase("quiz");
          }}
          onBack={() => router.back()}
          theme={theme}
          t={t}
        />
      )}

      {phase === "quiz" && (
        <QuizView
          quiz={quiz}
          qIndex={qIndex}
          selectedChoice={selectedChoice}
          revealed={revealed}
          correctCount={correctCount}
          sourceLang={sourceLang}
          theme={theme}
          t={t}
          onSelect={(idx) => setSelectedChoice(idx)}
          onReveal={() => {
            if (selectedChoice === null || !quiz) return;
            const q = quiz[qIndex];
            const isRight = selectedChoice === q.correct_index;
            if (isRight) setCorrectCount((c) => c + 1);
            void Haptics.notificationAsync(
              isRight
                ? Haptics.NotificationFeedbackType.Success
                : Haptics.NotificationFeedbackType.Warning
            );
            setRevealed(true);
          }}
          onNext={async () => {
            if (!quiz) return;
            if (qIndex + 1 < quiz.length) {
              setQIndex(qIndex + 1);
              setSelectedChoice(null);
              setRevealed(false);
              return;
            }
            const finalScore = correctCount / quiz.length;
            try {
              const res = await api<QuizCompletePayload>(
                `/api/units/${id}/complete-quiz`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    score: finalScore,
                    variant_used: unit.variant.variant_type,
                  }),
                }
              );
              setQuizResult(res);
              void Haptics.notificationAsync(
                res.passed
                  ? Haptics.NotificationFeedbackType.Success
                  : Haptics.NotificationFeedbackType.Warning
              );
              if (unit.practice_item_count > 0 && res.passed) {
                setPhase("practice");
              } else {
                setPhase("complete");
              }
            } catch (err) {
              setLoadError(err instanceof Error ? err.message : String(err));
            }
          }}
        />
      )}

      {phase === "practice" && (
        <PracticeView
          practice={practice}
          theme={theme}
          t={t}
          onFinish={() => setPhase("complete")}
          onOpenItem={(item) => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            if (item.item_type === "conversation_role") {
              // Open voice tutor in role-play mode
              router.push("/tutor/voice");
              return;
            }
            if (item.item_type === "drill") {
              setDrillItem(item);
              return;
            }
            // Reading / writing / listening — full players come in later batches
            Alert.alert(
              t("unitPlayer.practiceComingSoonTitle"),
              t("unitPlayer.practiceComingSoonBody"),
              [{ text: t("common.close"), style: "cancel" }]
            );
          }}
        />
      )}

      {drillItem && (
        <View style={StyleSheet.absoluteFill}>
          <DrillPlayer
            payload={drillItem.payload as unknown as DrillPayload}
            sourceLang={sourceLang}
            onClose={() => setDrillItem(null)}
            onFinish={({ correct, total }) => {
              const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
              const emoji =
                pct === 100 ? "🎉" : pct >= 70 ? "🔥" : pct >= 40 ? "✨" : "💪";
              Alert.alert(
                `${emoji} ${correct} / ${total}`,
                pct === 100
                  ? "Harika! Hepsini bildin."
                  : pct >= 70
                  ? "Çok iyi. Birkaçını daha görsen daha da oturur."
                  : "Sorun değil — pratik oturtur.",
                [{ text: "Tamam", onPress: () => setDrillItem(null) }],
                { cancelable: false }
              );
            }}
          />
        </View>
      )}

      {phase === "complete" && (
        <CompleteView
          quizResult={quizResult}
          onNext={() => {
            if (quizResult?.next_unit_id) {
              router.replace(`/unit/${quizResult.next_unit_id}`);
            } else {
              router.replace("/(tabs)/learn");
            }
          }}
          theme={theme}
          t={t}
        />
      )}
    </Screen>
  );
}

// ---------------- ProgressBar ----------------

function ProgressBar({
  index,
  theme,
  t,
}: {
  index: number;
  theme: ReturnType<typeof useTheme>;
  t: any;
}) {
  const labels = [
    t("unitPlayer.phaseConcept"),
    t("unitPlayer.phaseQuiz"),
    t("unitPlayer.phasePractice"),
  ];
  return (
    <View style={styles.progressRow}>
      {labels.map((label, i) => {
        const done = i < index;
        const active = i === index;
        return (
          <View key={i} style={styles.progressStep}>
            <View
              style={[
                styles.progressDot,
                {
                  backgroundColor: active
                    ? theme.colors.accent
                    : done
                    ? theme.colors.accent
                    : theme.colors.surface,
                  borderColor: active || done ? theme.colors.accent : theme.colors.border,
                },
              ]}
            >
              {done ? (
                <IconSymbol name="checkmark" size={13} color="#FFFFFF" />
              ) : (
                <Text
                  variant="caption"
                  color={active ? "white" : "textSecondary"}
                  style={{ fontSize: 11, ...FONT.bold }}
                >
                  {i + 1}
                </Text>
              )}
            </View>
            <Text
              variant="caption"
              color={active ? "text" : done ? "text" : "textSecondary"}
              style={[{ fontSize: 12 }, active ? FONT.semibold : FONT.medium]}
            >
              {label}
            </Text>
            {i < labels.length - 1 && (
              <View
                style={[
                  styles.progressLine,
                  { backgroundColor: done ? theme.colors.accent : theme.colors.border },
                ]}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

// ---------------- ConceptView ----------------

function ConceptView({
  titleI18n,
  rendered,
  xpReward,
  durationMin,
  sourceLang,
  targetLang,
  onDone,
  onBack,
  theme,
  t,
}: {
  titleI18n: Record<string, string>;
  rendered: RenderedBody;
  xpReward: number;
  durationMin: number;
  sourceLang: string;
  targetLang: string;
  onDone: () => void;
  onBack: () => void;
  theme: ReturnType<typeof useTheme>;
  t: any;
}) {
  // Bilingual title: native (small green above) + target (big salmon serif below).
  const heroTitle = bilingual(titleI18n, undefined, sourceLang, targetLang);
  const takeaway = bilingual(
    rendered.key_takeaway_i18n,
    rendered.key_takeaway,
    sourceLang,
    targetLang
  );
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120, paddingHorizontal: 0 }}
      >
        {/* HERO — chips + centered bilingual title + optional emoji + intro */}
        <View style={styles.hero}>
          <View style={[styles.chipRow, { justifyContent: "center" }]}>
            <MetaChip icon="clock.fill" text={`${durationMin} dk`} theme={theme} />
            <MetaChip
              icon="sparkles"
              text={`${xpReward} XP`}
              theme={theme}
              variant="accent"
            />
          </View>

          <BilingualHero
            targetTitle={heroTitle.target}
            nativeTitle={heroTitle.native ?? ""}
            subtitle={rendered.intro}
            emoji={rendered.hero_emoji}
            marginTop={SPACING.lg}
          />

          {takeaway.target && (
            <View
              style={[
                styles.keyTakeaway,
                {
                  backgroundColor: theme.colors.accentSoft,
                  borderLeftColor: theme.colors.accent,
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <CustomEmoji code="💡" size={18} />
                <Text
                  variant="caption"
                  style={{
                    color: theme.colors.accent,
                    textTransform: "uppercase",
                    letterSpacing: 1.2,
                    fontSize: 11,
                    ...FONT.bold,
                  }}
                >
                  {t("unitPlayer.keyTakeaway")}
                </Text>
              </View>
              {/* Target-language takeaway — prominent, serif italic */}
              <Text
                variant="body"
                style={{
                  marginTop: SPACING.xs,
                  ...FONT.serifMedium,
                  fontStyle: "italic",
                  fontSize: 18,
                  lineHeight: 24,
                  color: theme.colors.text,
                }}
              >
                {takeaway.target}
              </Text>
              {takeaway.native && (
                <Text
                  variant="caption"
                  style={{
                    marginTop: 6,
                    fontSize: 13,
                    lineHeight: 18,
                    color: theme.colors.textSecondary,
                    ...FONT.medium,
                  }}
                >
                  {takeaway.native}
                </Text>
              )}
            </View>
          )}
        </View>

        {/* SECTIONS */}
        {rendered.sections.map((rawSection, i) => {
          const s = normalizeSection(rawSection);
          const sectionNum = String(i + 1).padStart(2, "0");
          return (
            <View key={i} style={styles.sectionBlock}>
              {/* Numbered divider */}
              <View style={styles.numberedDivider}>
                <View
                  style={[
                    styles.dividerLine,
                    { backgroundColor: theme.colors.border },
                  ]}
                />
                <View
                  style={[
                    styles.dividerChip,
                    { backgroundColor: theme.colors.background, borderColor: theme.colors.border },
                  ]}
                >
                  <Text
                    variant="caption"
                    style={{
                      ...FONT.bold,
                      color: theme.colors.textSecondary,
                      letterSpacing: 2,
                      fontSize: 11,
                    }}
                  >
                    {sectionNum}
                  </Text>
                </View>
                <View
                  style={[
                    styles.dividerLine,
                    { backgroundColor: theme.colors.border },
                  ]}
                />
              </View>

              {/* Bilingual section header — target big coral, native small sage */}
              {(() => {
                const sh = bilingual(s.heading_i18n, s.heading, sourceLang, targetLang);
                return (
                  <View style={styles.sectionHeader}>
                    <View
                      style={[
                        styles.sectionIconWrap,
                        { backgroundColor: theme.colors.accentSoft },
                      ]}
                    >
                      {s.icon && !/^[a-z.]+$/.test(s.icon) ? (
                        <Text style={{ fontSize: 20 }}>{s.icon}</Text>
                      ) : (
                        <IconSymbol
                          name={((s.icon as any) || iconForSection(sh.target)) as any}
                          size={18}
                          color={theme.colors.accent}
                        />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        variant="heading"
                        style={{
                          ...FONT.bold,
                          letterSpacing: 0.2,
                          textTransform: "uppercase",
                          fontSize: 16,
                          color: theme.colors.accent,
                          lineHeight: 20,
                        }}
                      >
                        {sh.target}
                      </Text>
                      {sh.native && (
                        <Text
                          variant="caption"
                          style={{
                            marginTop: 2,
                            ...FONT.medium,
                            color: theme.colors.sage,
                            fontSize: 12,
                            letterSpacing: 0.6,
                            textTransform: "uppercase",
                          }}
                        >
                          {sh.native}
                        </Text>
                      )}
                    </View>
                  </View>
                );
              })()}

              {/* Blocks */}
              <View style={{ gap: SPACING.md, marginTop: SPACING.md }}>
                {s.blocks.map((b, bi) => (
                  <BlockRenderer key={bi} block={b} theme={theme} />
                ))}
              </View>
            </View>
          );
        })}

        {/* EXAMPLES — quote style */}
        <View style={styles.examplesBlock}>
          <View style={styles.numberedDivider}>
            <View
              style={[styles.dividerLine, { backgroundColor: theme.colors.border }]}
            />
            <View
              style={[
                styles.dividerChip,
                { backgroundColor: theme.colors.background, borderColor: theme.colors.border },
              ]}
            >
              <CustomEmoji code="✨" size={18} />
            </View>
            <View
              style={[styles.dividerLine, { backgroundColor: theme.colors.border }]}
            />
          </View>

          <View style={styles.sectionHeader}>
            <View
              style={[
                styles.sectionIconWrap,
                { backgroundColor: theme.colors.accentSoft },
              ]}
            >
              <IconSymbol
                name="quote.bubble.fill"
                size={18}
                color={theme.colors.accent}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                variant="heading"
                style={{
                  ...FONT.bold,
                  letterSpacing: 0.2,
                  textTransform: "uppercase",
                  fontSize: 16,
                  color: theme.colors.accent,
                  lineHeight: 20,
                }}
              >
                EXAMPLES
              </Text>
              <Text
                variant="caption"
                style={{
                  marginTop: 2,
                  ...FONT.medium,
                  color: theme.colors.sage,
                  fontSize: 12,
                  letterSpacing: 0.6,
                  textTransform: "uppercase",
                }}
              >
                ÖRNEKLER
              </Text>
            </View>
          </View>

          <View style={{ gap: SPACING.md, marginTop: SPACING.md }}>
            {rendered.examples.map((e, i) => (
              <ExampleCard key={i} example={e} theme={theme} sourceLang={sourceLang} />
            ))}
          </View>
        </View>

        {/* Bottom padding for sticky CTA */}
        <View style={{ height: SPACING.xl }} />
      </ScrollView>

      {/* Sticky bottom CTA */}
      <View style={[styles.stickyCta, { backgroundColor: theme.colors.background }]}>
        <Button label={t("unitPlayer.startQuiz")} onPress={onDone} />
        <Pressable onPress={onBack} style={styles.backLink}>
          <IconSymbol name="chevron.left" size={14} color={theme.colors.textSecondary} />
          <Text variant="caption" color="textSecondary">
            {t("common.back")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// ---------------- BlockRenderer + block components ----------------

function BlockRenderer({
  block,
  theme,
}: {
  block: ConceptBlock;
  theme: ReturnType<typeof useTheme>;
}) {
  switch (block.type) {
    case "paragraph":
      return <RichText source={block.body} theme={theme} />;
    case "callout":
      return <CalloutView block={block} theme={theme} />;
    case "pull_quote":
      return <PullQuoteView block={block} theme={theme} />;
    case "pair":
      return <PairView block={block} theme={theme} />;
    default:
      return null;
  }
}

// Callout block — flavored coloring for tip/warning/insight/note
function CalloutView({
  block,
  theme,
}: {
  block: CalloutBlock;
  theme: ReturnType<typeof useTheme>;
}) {
  const palette = {
    tip: { bg: theme.colors.skySoft, fg: theme.colors.sky, icon: "💡" },
    insight: { bg: theme.colors.accentSoft, fg: theme.colors.accent, icon: "✨" },
    warning: {
      bg: "rgba(232,155,43,0.15)",
      fg: theme.colors.warning,
      icon: "⚠️",
    },
    note: { bg: theme.colors.surface, fg: theme.colors.textSecondary, icon: "📝" },
  }[block.flavor];

  return (
    <View
      style={[
        styles.calloutCard,
        { backgroundColor: palette.bg, borderLeftColor: palette.fg },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.xs }}>
        <CustomEmoji code={palette.icon} size={18} />
        {block.title && (
          <Text
            variant="caption"
            style={{
              ...FONT.bold,
              color: palette.fg,
              textTransform: "uppercase",
              letterSpacing: 1,
              fontSize: 11,
            }}
          >
            {block.title}
          </Text>
        )}
      </View>
      <View style={{ marginTop: block.title || palette.icon ? 6 : 0 }}>
        <RichText source={block.body} theme={theme} />
      </View>
    </View>
  );
}

// Pull quote — big serif italic with coral quote marks
function PullQuoteView({
  block,
  theme,
}: {
  block: PullQuoteBlock;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={styles.pullQuote}>
      <Text
        style={{
          fontSize: 60,
          lineHeight: 60,
          color: theme.colors.accent,
          ...FONT.serifHeavy,
          height: 40,
        }}
      >
        ‟
      </Text>
      <Text
        variant="title"
        style={{
          ...FONT.serif,
          fontStyle: "italic",
          fontSize: 22,
          lineHeight: 30,
          marginTop: -8,
          color: theme.colors.text,
        }}
      >
        {block.body}
      </Text>
      {block.attribution && (
        <Text
          variant="caption"
          color="textSecondary"
          style={{ marginTop: SPACING.xs, ...FONT.medium }}
        >
          — {block.attribution}
        </Text>
      )}
    </View>
  );
}

// Formal / Informal side-by-side pair
function PairView({
  block,
  theme,
}: {
  block: PairBlock;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={styles.pairRow}>
      <PairCard
        label={block.formal.label}
        icon={block.formal.icon ?? "🎩"}
        items={block.formal.items}
        bg={theme.colors.goldSoft}
        fg={theme.colors.gold}
      />
      <PairCard
        label={block.informal.label}
        icon={block.informal.icon ?? "👕"}
        items={block.informal.items}
        bg={theme.colors.sageSoft}
        fg={theme.colors.sage}
      />
    </View>
  );
}

function PairCard({
  label,
  icon,
  items,
  bg,
  fg,
}: {
  label: string;
  icon: string;
  items: string[];
  bg: string;
  fg: string;
}) {
  return (
    <View style={[styles.pairCard, { backgroundColor: bg, borderLeftColor: fg }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <CustomEmoji code={icon} size={16} />
        <Text
          variant="caption"
          style={{
            ...FONT.bold,
            color: fg,
            textTransform: "uppercase",
            letterSpacing: 1.2,
            fontSize: 11,
          }}
        >
          {label}
        </Text>
      </View>
      <View style={{ gap: 6, marginTop: SPACING.sm }}>
        {items.map((item, i) => (
          <Text key={i} variant="body" style={{ fontSize: 15, lineHeight: 20 }}>
            {item}
          </Text>
        ))}
      </View>
    </View>
  );
}

// ---------------- ExampleCard ----------------

function ExampleCard({
  example,
  theme,
  sourceLang: _sourceLang,
}: {
  example: Example;
  theme: ReturnType<typeof useTheme>;
  sourceLang: string;
}) {
  const translation = example.translation_i18n?.tr;
  const hasTranslation = !!translation && translation.trim() !== example.target.trim();

  const isSpeakerA = example.speaker === "A";
  const isSpeakerB = example.speaker === "B";
  const isConversation = isSpeakerA || isSpeakerB;

  const bubbleColor = isSpeakerB ? theme.colors.sage : theme.colors.accent;
  const bubbleSoftBg = isSpeakerB ? theme.colors.sageSoft : theme.colors.accentSoft;

  const avatarLabel =
    example.speaker_name?.charAt(0).toUpperCase() ?? example.speaker ?? "";
  const displayName =
    example.speaker_name ?? (isSpeakerA ? "Speaker A" : isSpeakerB ? "Speaker B" : "");

  // Audio playback via ElevenLabs TTS (cached in Supabase Storage on the backend).
  const player = useAudioPlayer();
  const audioUrlRef = useRef<string | null>(null);
  const [audioBusy, setAudioBusy] = useState<"idle" | "loading" | "playing">("idle");

  useEffect(() => {
    const sub = player.addListener("playbackStatusUpdate", (s) => {
      if (!s.playing && audioBusy === "playing") {
        setAudioBusy("idle");
      }
    });
    return () => sub.remove();
  }, [player, audioBusy]);

  async function handlePlay() {
    if (audioBusy === "playing") {
      player.pause();
      setAudioBusy("idle");
      return;
    }
    if (audioUrlRef.current) {
      player.play();
      setAudioBusy("playing");
      return;
    }
    setAudioBusy("loading");
    try {
      const res = await api<{ url: string }>("/api/tts", {
        method: "POST",
        body: JSON.stringify({ text: example.target, accent: "en-US" }),
      });
      audioUrlRef.current = res.url;
      player.replace({ uri: res.url });
      player.play();
      setAudioBusy("playing");
    } catch (err) {
      console.warn("tts failed", err);
      setAudioBusy("idle");
    }
  }

  const bubble = (
    <View style={{ width: isConversation ? "90%" : "100%" }}>
      {isConversation && (
        <View
          style={[
            styles.speakerChip,
            isSpeakerB && { justifyContent: "flex-end" },
          ]}
        >
          {isSpeakerB && (
            <Text
              variant="caption"
              style={{
                ...FONT.semibold,
                color: bubbleColor,
                textTransform: "uppercase",
                letterSpacing: 0.8,
                fontSize: 11,
              }}
            >
              {displayName}
            </Text>
          )}
          <View style={[styles.speakerAvatar, { backgroundColor: bubbleColor }]}>
            <Text
              variant="caption"
              style={{ color: "#FFFFFF", ...FONT.bold, fontSize: 11 }}
            >
              {avatarLabel}
            </Text>
          </View>
          {isSpeakerA && (
            <Text
              variant="caption"
              style={{
                ...FONT.semibold,
                color: bubbleColor,
                textTransform: "uppercase",
                letterSpacing: 0.8,
                fontSize: 11,
              }}
            >
              {displayName}
            </Text>
          )}
        </View>
      )}

      <View
        style={[
          styles.exampleCard,
          {
            borderColor: bubbleSoftBg,
            backgroundColor: theme.colors.background,
          },
          isSpeakerA && { borderLeftWidth: 4, borderLeftColor: bubbleColor },
          isSpeakerB && { borderRightWidth: 4, borderRightColor: bubbleColor },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              ...FONT.serifMedium,
              fontStyle: "italic",
              fontSize: 20,
              lineHeight: 26,
              color: theme.colors.text,
            }}
          >
            {example.target}
          </Text>

          {hasTranslation && (
            <Text
              style={{
                marginTop: 6,
                fontSize: 15,
                lineHeight: 20,
                color: theme.colors.textSecondary,
                ...FONT.medium,
              }}
            >
              {translation}
            </Text>
          )}

          <Pressable
            onPress={handlePlay}
            hitSlop={8}
            style={({ pressed }) => [
              styles.audioPlayRow,
              isSpeakerB && { justifyContent: "flex-end" },
              { opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <View
              style={[
                styles.audioPlayBtn,
                { backgroundColor: bubbleColor },
              ]}
            >
              {audioBusy === "loading" ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <IconSymbol
                  name={audioBusy === "playing" ? "pause.fill" : "play.fill"}
                  size={10}
                  color="#FFFFFF"
                />
              )}
            </View>
            <Text
              variant="caption"
              color="textSecondary"
              style={{ fontSize: 11, ...FONT.medium }}
            >
              {example.audio_hint ?? "listen"}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  if (isConversation) {
    return (
      <View
        style={{
          flexDirection: "row",
          justifyContent: isSpeakerA ? "flex-start" : "flex-end",
        }}
      >
        {bubble}
      </View>
    );
  }
  return bubble;
}

// ---------------- MetaChip ----------------

function MetaChip({
  icon,
  text,
  theme,
  variant = "surface",
}: {
  icon: string;
  text: string;
  theme: ReturnType<typeof useTheme>;
  variant?: "surface" | "accent";
}) {
  const bg = variant === "accent" ? theme.colors.accent : theme.colors.surface;
  const fg = variant === "accent" ? "#FFFFFF" : theme.colors.textSecondary;
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <IconSymbol name={icon as any} size={12} color={fg} />
      <Text
        variant="caption"
        style={{ color: fg, ...FONT.semibold, fontSize: 12 }}
      >
        {text}
      </Text>
    </View>
  );
}

// ---------------- QuizView ----------------

function QuizView({
  quiz,
  qIndex,
  selectedChoice,
  revealed,
  correctCount,
  sourceLang,
  theme,
  t,
  onSelect,
  onReveal,
  onNext,
}: {
  quiz: QuizQuestion[] | null;
  qIndex: number;
  selectedChoice: number | null;
  revealed: boolean;
  correctCount: number;
  sourceLang: string;
  theme: ReturnType<typeof useTheme>;
  t: any;
  onSelect: (i: number) => void;
  onReveal: () => void;
  onNext: () => void;
}) {
  if (!quiz) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.accent} />
      </View>
    );
  }
  const q = quiz[qIndex];
  const progress = (qIndex + (revealed ? 1 : 0)) / quiz.length;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 140 }}
      >
        {/* Progress + counter */}
        <View style={styles.quizCounter}>
          <Text
            variant="caption"
            style={{
              ...FONT.bold,
              color: theme.colors.accent,
              letterSpacing: 1.2,
              fontSize: 11,
              textTransform: "uppercase",
            }}
          >
            {t("unitPlayer.quizProgress", { current: qIndex + 1, total: quiz.length })}
          </Text>
          <View
            style={[
              styles.miniProgressBar,
              { backgroundColor: theme.colors.border },
            ]}
          >
            <View
              style={[
                styles.miniProgressFill,
                {
                  backgroundColor: theme.colors.accent,
                  width: `${Math.round(progress * 100)}%`,
                },
              ]}
            />
          </View>
        </View>

        {/* Question */}
        <Text
          variant="title"
          style={{
            marginTop: SPACING.lg,
            ...FONT.bold,
            fontSize: 26,
            lineHeight: 34,
          }}
        >
          {q.question_i18n["en"] ?? localized(q.question_i18n, "en")}
        </Text>

        {/* Choices */}
        <View style={{ gap: SPACING.sm, marginTop: SPACING.xl }}>
          {q.choices.map((c, i) => (
            <ChoiceCard
              key={i}
              choice={c}
              index={i}
              isSelected={selectedChoice === i}
              isCorrect={i === q.correct_index}
              revealed={revealed}
              sourceLang={sourceLang}
              theme={theme}
              onPress={() => onSelect(i)}
            />
          ))}
        </View>

        {revealed && (
          <View
            style={[
              styles.explanationCard,
              {
                backgroundColor:
                  selectedChoice === q.correct_index
                    ? "#E8F5E9" // soft mint for correct
                    : theme.colors.accentSoft, // coral soft for wrong
                borderColor:
                  selectedChoice === q.correct_index
                    ? "#43A047"
                    : theme.colors.accent,
              },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.xs }}>
              <IconSymbol
                name={
                  selectedChoice === q.correct_index
                    ? "checkmark.circle.fill"
                    : "exclamationmark.circle.fill"
                }
                size={18}
                color={selectedChoice === q.correct_index ? "#43A047" : theme.colors.accent}
              />
              <Text
                variant="caption"
                style={{
                  ...FONT.bold,
                  color:
                    selectedChoice === q.correct_index
                      ? "#43A047"
                      : theme.colors.accent,
                  letterSpacing: 0.8,
                  textTransform: "uppercase",
                  fontSize: 11,
                }}
              >
                {t("unitPlayer.explanation")}
              </Text>
            </View>
            {/* Explanation — English big, Turkish safety-net small underneath */}
            <Text variant="body" style={{ marginTop: SPACING.xs, lineHeight: 22 }}>
              {q.explanation_i18n["en"] ?? localized(q.explanation_i18n, "en")}
            </Text>
            {q.explanation_i18n["tr"] && q.explanation_i18n["tr"] !== q.explanation_i18n["en"] && (
              <Text
                variant="caption"
                color="textSecondary"
                style={{
                  marginTop: SPACING.xs,
                  fontSize: 13,
                  lineHeight: 19,
                  ...FONT.medium,
                }}
              >
                {q.explanation_i18n["tr"]}
              </Text>
            )}
          </View>
        )}
      </ScrollView>

      {/* Sticky bottom CTA */}
      <View style={[styles.stickyCta, { backgroundColor: theme.colors.background }]}>
        {!revealed ? (
          <Button
            label={t("unitPlayer.check")}
            disabled={selectedChoice === null}
            onPress={onReveal}
          />
        ) : (
          <Button
            label={
              qIndex + 1 < quiz.length
                ? t("unitPlayer.nextQuestion")
                : t("unitPlayer.finishQuiz")
            }
            onPress={onNext}
          />
        )}
        <Text
          variant="caption"
          color="textSecondary"
          align="center"
          style={{ marginTop: SPACING.xs, fontSize: 11 }}
        >
          {t("unitPlayer.scoreSoFar", {
            correct: correctCount,
            total: qIndex + (revealed ? 1 : 0),
          })}
        </Text>
      </View>
    </View>
  );
}

// ---------------- ChoiceCard ----------------

function ChoiceCard({
  choice,
  index,
  isSelected,
  isCorrect,
  revealed,
  sourceLang,
  theme,
  onPress,
}: {
  choice: QuizChoice;
  index: number;
  isSelected: boolean;
  isCorrect: boolean;
  revealed: boolean;
  sourceLang: string;
  theme: ReturnType<typeof useTheme>;
  onPress: () => void;
}) {
  const showAsCorrect = revealed && isCorrect;
  const showAsWrong = revealed && isSelected && !isCorrect;

  let bg: string = theme.colors.surface;
  let borderColor: string = theme.colors.border;
  let letterColor: string = theme.colors.textSecondary;
  const textColor: "text" | "white" = "text";

  if (showAsCorrect) {
    bg = "#E8F5E9";
    borderColor = "#43A047";
    letterColor = "#43A047";
  } else if (showAsWrong) {
    bg = theme.colors.accentSoft;
    borderColor = theme.colors.accent;
    letterColor = theme.colors.accent;
  } else if (isSelected) {
    bg = theme.colors.accentSoft;
    borderColor = theme.colors.accent;
    letterColor = theme.colors.accent;
  }

  const letter = String.fromCharCode(65 + index); // A/B/C/D

  return (
    <Pressable
      disabled={revealed}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choiceCard,
        {
          backgroundColor: bg,
          borderColor,
          transform: [{ scale: pressed && !revealed ? 0.985 : 1 }],
        },
      ]}
    >
      <View
        style={[
          styles.choiceLetter,
          {
            borderColor: letterColor,
            backgroundColor: showAsCorrect || showAsWrong || isSelected ? letterColor : "transparent",
          },
        ]}
      >
        {showAsCorrect ? (
          <IconSymbol name="checkmark" size={12} color="#FFFFFF" />
        ) : showAsWrong ? (
          <IconSymbol name="xmark" size={12} color="#FFFFFF" />
        ) : (
          <Text
            variant="caption"
            style={{
              ...FONT.bold,
              color: isSelected ? "#FFFFFF" : letterColor,
              fontSize: 12,
            }}
          >
            {letter}
          </Text>
        )}
      </View>
      <View style={{ flex: 1 }}>
        {/* Choice — English only. No Turkish subtitle: forces the learner to
            parse the English on their own during the check (that's the point). */}
        <Text
          variant="bodyMedium"
          color={textColor}
          style={{ ...FONT.medium, fontSize: 16, lineHeight: 22 }}
        >
          {choice.i18n["en"] ?? choice.target}
        </Text>
      </View>
    </Pressable>
  );
}

// ---------------- PracticeView ----------------

function PracticeView({
  practice,
  theme,
  t,
  onFinish,
  onOpenItem,
}: {
  practice: PracticeItem[] | null;
  theme: ReturnType<typeof useTheme>;
  t: any;
  onFinish: () => void;
  onOpenItem: (item: PracticeItem) => void;
}) {
  if (!practice) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.accent} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        <View style={styles.practiceHero}>
          <View
            style={[
              styles.practiceIconLg,
              { backgroundColor: theme.colors.accentSoft },
            ]}
          >
            <IconSymbol name="figure.walk" size={26} color={theme.colors.accent} />
          </View>
          <Text variant="title" style={{ marginTop: SPACING.md, ...FONT.bold }}>
            {t("unitPlayer.practiceTitle")}
          </Text>
          <Text
            variant="body"
            color="textSecondary"
            style={{ marginTop: SPACING.xs, lineHeight: 22 }}
          >
            {t("unitPlayer.practiceSubtitle")}
          </Text>
        </View>

        <View style={{ gap: SPACING.md, marginTop: SPACING.lg }}>
          {practice.map((item) => (
            <PracticeCard
              key={item.id}
              item={item}
              theme={theme}
              t={t}
              onPress={() => onOpenItem(item)}
            />
          ))}
        </View>
      </ScrollView>

      <View style={[styles.stickyCta, { backgroundColor: theme.colors.background }]}>
        <Button label={t("unitPlayer.finishUnit")} onPress={onFinish} />
      </View>
    </View>
  );
}

// ---------------- PracticeCard ----------------

function PracticeCard({
  item,
  theme,
  t,
  onPress,
}: {
  item: PracticeItem;
  theme: ReturnType<typeof useTheme>;
  t: any;
  onPress: () => void;
}) {
  const iconMap: Record<PracticeItem["item_type"], string> = {
    drill: "dumbbell.fill",
    conversation_role: "person.wave.2.fill",
    reading_task: "book.fill",
    writing_task: "pencil.and.outline",
    listening: "waveform",
  };
  return (
    <Pressable
      onPress={item.is_unlocked ? onPress : undefined}
      disabled={!item.is_unlocked}
      style={({ pressed }) => [
        styles.practiceCard,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: item.is_unlocked ? (pressed ? 0.85 : 1) : 0.55,
          transform: [{ scale: pressed && item.is_unlocked ? 0.985 : 1 }],
        },
      ]}
    >
      <View
        style={[
          styles.practiceIconSm,
          { backgroundColor: theme.colors.accentSoft },
        ]}
      >
        <IconSymbol
          name={iconMap[item.item_type] as any}
          size={20}
          color={theme.colors.accent}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="bodyMedium" style={{ ...FONT.semibold, fontSize: 16 }}>
          {t(`unitPlayer.practiceItemType.${item.item_type}`)}
        </Text>
        <Text
          variant="caption"
          color="textSecondary"
          style={{ marginTop: 3, lineHeight: 18 }}
        >
          {item.is_unlocked
            ? t(`unitPlayer.practiceItemDesc.${item.item_type}`)
            : t("unitPlayer.practiceLocked", { tier: item.required_tier })}
        </Text>
      </View>
      {!item.is_unlocked ? (
        <IconSymbol name="lock.fill" size={16} color={theme.colors.textSecondary} />
      ) : (
        <IconSymbol name="chevron.right" size={16} color={theme.colors.textSecondary} />
      )}
    </Pressable>
  );
}

// ---------------- CompleteView ----------------

function CompleteView({
  quizResult,
  onNext,
  theme,
  t,
}: {
  quizResult: QuizCompletePayload | null;
  onNext: () => void;
  theme: ReturnType<typeof useTheme>;
  t: any;
}) {
  // Trophy bounce animation
  const scale = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      tension: 100,
      useNativeDriver: true,
    }).start();
  }, [scale]);

  const passed = quizResult?.passed ?? false;

  return (
    <View style={styles.completeWrap}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <View
          style={[
            styles.completeIconWrap,
            {
              backgroundColor: passed ? theme.colors.sageSoft : theme.colors.accentSoft,
            },
          ]}
        >
          <CustomEmoji code={passed ? "🎉" : "🔥"} size={96} />
        </View>
      </Animated.View>

      <Text
        variant="display"
        align="center"
        style={{ marginTop: SPACING.xl, ...FONT.extrabold }}
      >
        {passed ? t("unitPlayer.completeTitle") : t("unitPlayer.tryAgainTitle")}
      </Text>

      {quizResult && (
        <View style={styles.completeStats}>
          <View style={styles.completeStat}>
            <Text
              variant="display"
              style={{
                fontSize: 32,
                ...FONT.extrabold,
                color: theme.colors.accent,
              }}
            >
              {Math.round(quizResult.score * 100)}%
            </Text>
            <Text variant="caption" color="textSecondary" style={{ marginTop: 2 }}>
              {t("unitPlayer.scoreLabel")}
            </Text>
          </View>
          <View
            style={[
              styles.completeStatDivider,
              { backgroundColor: theme.colors.border },
            ]}
          />
          <View style={styles.completeStat}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Text
                variant="display"
                style={{
                  fontSize: 32,
                  ...FONT.extrabold,
                  color: theme.colors.accent,
                }}
              >
                {quizResult.xp_awarded}
              </Text>
              <CustomEmoji code="⚡" size={26} />
            </View>
            <Text variant="caption" color="textSecondary" style={{ marginTop: 2 }}>
              XP
            </Text>
          </View>
          {quizResult.streak && quizResult.streak.after > 0 && (
            <>
              <View
                style={[
                  styles.completeStatDivider,
                  { backgroundColor: theme.colors.border },
                ]}
              />
              <View style={styles.completeStat}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text
                    variant="display"
                    style={{
                      fontSize: 32,
                      ...FONT.extrabold,
                      color: theme.colors.streak,
                    }}
                  >
                    {quizResult.streak.after}
                  </Text>
                  <CustomEmoji code="🔥" size={26} />
                </View>
                <Text variant="caption" color="textSecondary" style={{ marginTop: 2 }}>
                  {quizResult.streak.is_new_record ? "REKOR!" : t("profile.stats.streak")}
                </Text>
              </View>
            </>
          )}
        </View>
      )}

      {passed && quizResult && !quizResult.next_unit_id && (
        <View
          style={{
            marginTop: SPACING.xl,
            paddingVertical: SPACING.md,
            paddingHorizontal: SPACING.lg,
            borderRadius: RADIUS.lg,
            backgroundColor: theme.colors.goldSoft,
            borderLeftColor: theme.colors.gold,
            borderLeftWidth: 4,
            flexDirection: "row",
            alignItems: "center",
            gap: SPACING.md,
            alignSelf: "stretch",
          }}
        >
          <CustomEmoji code="🏆" size={36} />
          <View style={{ flex: 1 }}>
            <Text
              style={{
                ...FONT.bold,
                fontSize: 15,
                color: theme.colors.gold,
              }}
            >
              Paketi tamamladın!
            </Text>
            <Text variant="caption" color="textSecondary" style={{ marginTop: 2, lineHeight: 16 }}>
              Bir sonraki seviyeye geçmek için Learn sekmesinden yeni bir paket seç.
            </Text>
          </View>
        </View>
      )}

      <View style={{ marginTop: SPACING.xxl, alignSelf: "stretch", gap: SPACING.sm }}>
        <Button
          label={
            quizResult?.next_unit_id
              ? t("unitPlayer.nextUnit")
              : t("unitPlayer.backToLearn")
          }
          onPress={onNext}
        />
      </View>
    </View>
  );
}

// ---------------- RichText (minimal inline markdown) ----------------
//
// Parses **bold**, *italic*, and "- bullet" list items. Zero external deps,
// pure RN Text — plays nicely with Apple-native rendering pipeline.

function RichText({
  source,
  theme,
}: {
  source: string;
  theme: ReturnType<typeof useTheme>;
}) {
  const lines = source.split("\n");
  const blocks: Array<{ kind: "para" | "bullet"; text: string }> = [];
  let paraBuf: string[] = [];
  const flushPara = () => {
    if (paraBuf.length > 0) {
      blocks.push({ kind: "para", text: paraBuf.join(" ") });
      paraBuf = [];
    }
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^-\s+/.test(trimmed)) {
      flushPara();
      blocks.push({ kind: "bullet", text: trimmed.replace(/^-\s+/, "") });
    } else if (trimmed === "") {
      flushPara();
    } else {
      paraBuf.push(trimmed);
    }
  }
  flushPara();

  return (
    <View style={{ gap: SPACING.sm }}>
      {blocks.map((b, i) =>
        b.kind === "para" ? (
          <RNText key={i} style={[TEXT.body, { color: theme.colors.text }]}>
            {renderInline(b.text, theme)}
          </RNText>
        ) : (
          <View key={i} style={styles.bulletRow}>
            <View style={[styles.bulletDot, { backgroundColor: theme.colors.accent }]} />
            <RNText style={[TEXT.body, { color: theme.colors.text, flex: 1 }]}>
              {renderInline(b.text, theme)}
            </RNText>
          </View>
        )
      )}
    </View>
  );
}

// Split a paragraph into inline spans for **bold** and *italic*.
// Regex captures both syntaxes at once, preserves surrounding text.
function renderInline(text: string, theme: ReturnType<typeof useTheme>) {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  return tokens.map((tok, i) => {
    if (/^\*\*[^*]+\*\*$/.test(tok)) {
      return (
        <RNText
          key={i}
          style={{ ...FONT.bold, color: theme.colors.text }}
        >
          {tok.slice(2, -2)}
        </RNText>
      );
    }
    if (/^\*[^*]+\*$/.test(tok)) {
      return (
        <RNText
          key={i}
          style={{
            ...FONT.medium,
            fontStyle: "italic",
            color: theme.colors.accent,
          }}
        >
          {tok.slice(1, -1)}
        </RNText>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

// ---------------- Styles ----------------

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl },

  // Progress bar
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.lg,
    paddingHorizontal: SPACING.xs,
  },
  progressStep: {
    flexDirection: "row",
    alignItems: "center",
    flex: 0,
  },
  progressDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginRight: SPACING.xs,
  },
  progressLine: {
    width: 24,
    height: 2,
    marginHorizontal: SPACING.sm,
    borderRadius: 1,
  },

  // Hero
  hero: {
    marginBottom: SPACING.xl,
  },
  heroEmoji: {
    fontSize: 48,
    marginTop: SPACING.md,
    lineHeight: 56,
  },
  keyTakeaway: {
    marginTop: SPACING.lg,
    padding: SPACING.md,
    paddingLeft: SPACING.lg,
    borderRadius: RADIUS.md,
    borderLeftWidth: 4,
  },
  // Numbered magazine-style divider between sections
  numberedDivider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: SPACING.xl,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerChip: {
    marginHorizontal: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  // Callout card (tip/warning/insight/note)
  calloutCard: {
    padding: SPACING.md,
    paddingLeft: SPACING.lg,
    borderRadius: RADIUS.md,
    borderLeftWidth: 4,
  },
  // Formal/Informal pair
  pairRow: {
    flexDirection: "row",
    gap: SPACING.sm,
  },
  pairCard: {
    flex: 1,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderLeftWidth: 4,
    minHeight: 80,
  },
  // Pull quote — big serif italic
  pullQuote: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.md,
  },
  audioHintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: SPACING.sm,
    opacity: 0.55,
  },
  audioPlayRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: SPACING.sm,
  },
  audioPlayBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  exampleWrap: {
    alignSelf: "stretch",
  },
  speakerChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  speakerAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  unitTitle: {
    marginTop: SPACING.md,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.5,
  },
  chipRow: { flexDirection: "row", gap: SPACING.xs },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },

  // Sections
  sectionBlock: {
    marginBottom: SPACING.xl,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  sectionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionBody: {
    paddingLeft: 48,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 10,
  },

  // Examples
  examplesBlock: {
    marginTop: SPACING.md,
  },
  exampleCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
  playButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  // Sticky bottom CTA
  stickyCta: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 0,
  },
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginTop: SPACING.sm,
    padding: SPACING.xs,
  },

  // Quiz
  quizCounter: {
    marginTop: SPACING.xs,
    gap: SPACING.xs,
  },
  miniProgressBar: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  miniProgressFill: {
    height: "100%",
    borderRadius: 2,
  },
  choiceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
  choiceLetter: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  explanationCard: {
    marginTop: SPACING.lg,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderLeftWidth: 4,
  },

  // Practice
  practiceHero: {
    marginBottom: SPACING.md,
  },
  practiceIconLg: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  practiceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
  practiceIconSm: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  // Complete
  completeWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
  },
  completeIconWrap: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: "center",
    justifyContent: "center",
  },
  completeStats: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xl,
    marginTop: SPACING.xl,
  },
  completeStat: { alignItems: "center", minWidth: 90 },
  completeStatDivider: { width: 1, height: 48 },
});
