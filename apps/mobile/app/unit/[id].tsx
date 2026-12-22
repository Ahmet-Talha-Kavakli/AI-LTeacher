import { useEffect, useState, useMemo, useRef } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  Animated,
  Alert,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import i18next from "i18next";
import * as Haptics from "expo-haptics";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { DrillPlayer, type DrillPayload } from "@/components/lesson/drill-player";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { api } from "@/lib/api";
import type {
  UnitPayload,
  QuizChoice,
  QuizQuestion,
  PracticeItem,
  QuizCompletePayload,
  Phase,
} from "@/components/unit/types";
import { localized } from "@/components/unit/helpers";
import { ProgressBar } from "@/components/unit/progress-bar";
import { ConceptView } from "@/components/unit/concept-view";
import { sharedStyles } from "@/components/unit/styles";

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
        <View style={sharedStyles.center}>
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
        <View style={sharedStyles.center}>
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
      <View style={sharedStyles.center}>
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
      <View style={[sharedStyles.stickyCta, { backgroundColor: theme.colors.background }]}>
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
      <View style={sharedStyles.center}>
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

      <View style={[sharedStyles.stickyCta, { backgroundColor: theme.colors.background }]}>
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

// ---------------- Styles ----------------

const styles = StyleSheet.create({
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
