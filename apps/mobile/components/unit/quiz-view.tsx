import { View, StyleSheet, ScrollView, ActivityIndicator, Pressable } from "react-native";

import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import type { QuizQuestion, QuizChoice } from "./types";
import { localized } from "./helpers";
import { sharedStyles } from "./styles";

export function QuizView({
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

const styles = StyleSheet.create({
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
});
