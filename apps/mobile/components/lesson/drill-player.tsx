import { useMemo, useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import * as Haptics from "expo-haptics";

import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";

// Drill practice player.
// Consumes a drill practice-item payload of shape:
//   { prompts: Array<{ stem, expected_response, hint? }> }
//
// The learner reads the stem, types their answer, taps "Check", and gets
// instant feedback. Wrong answers reveal the expected response and let the
// learner move on — this is drill practice, not a graded quiz. XP awarded
// at completion by the caller.

export type DrillPrompt = {
  stem: string;
  expected_response: string;
  hint?: string;
};

export type DrillPayload = {
  prompts: DrillPrompt[];
};

export function DrillPlayer({
  payload,
  onFinish,
  onClose,
  sourceLang,
}: {
  payload: DrillPayload;
  onFinish: (result: { correct: number; total: number }) => void;
  onClose: () => void;
  sourceLang: "tr" | "en" | "es" | string;
}) {
  const theme = useTheme();
  const prompts = payload.prompts ?? [];
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [checked, setChecked] = useState(false);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [correctCount, setCorrectCount] = useState(0);

  const current = prompts[index];
  const total = prompts.length;

  const localeStrings = useMemo(
    () => ({
      titleTarget: "Drill",
      titleNative: sourceLang === "tr" ? "Alıştırma" : "Práctica",
      placeholderTarget: "Type your answer…",
      placeholderNative: sourceLang === "tr" ? "Cevabını yaz…" : "Escribe tu respuesta…",
      checkTarget: "Check",
      checkNative: sourceLang === "tr" ? "Kontrol et" : "Comprobar",
      nextTarget: "Next",
      nextNative: sourceLang === "tr" ? "Devam" : "Siguiente",
      finishTarget: "Finish",
      finishNative: sourceLang === "tr" ? "Bitir" : "Terminar",
      correctTarget: "Correct!",
      correctNative: sourceLang === "tr" ? "Doğru!" : "¡Correcto!",
      incorrectTarget: "Not quite — the answer is:",
      incorrectNative: sourceLang === "tr" ? "Tam olarak değil — doğru cevap:" : "Casi — la respuesta es:",
      progressTarget: (i: number, n: number) => `${i} / ${n}`,
      hintPrefixTarget: "Hint",
      hintPrefixNative: sourceLang === "tr" ? "İpucu" : "Pista",
    }),
    [sourceLang]
  );

  function normalize(s: string): string {
    return s
      .trim()
      .toLowerCase()
      .replace(/[.,!?;:"']/g, "")
      .replace(/\s+/g, " ");
  }

  function handleCheck() {
    if (!current) return;
    const correct = normalize(answer) === normalize(current.expected_response);
    setIsCorrect(correct);
    setChecked(true);
    if (correct) setCorrectCount((c) => c + 1);
    void Haptics.notificationAsync(
      correct
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning
    );
  }

  function handleNext() {
    if (!prompts.length) return;
    if (index + 1 >= prompts.length) {
      onFinish({ correct: correctCount, total });
      return;
    }
    setIndex(index + 1);
    setAnswer("");
    setChecked(false);
    setIsCorrect(null);
  }

  if (!current) {
    return (
      <View style={[styles.wrap, { backgroundColor: theme.colors.background }]}>
        <Text variant="body" color="textSecondary" align="center">
          No drill prompts.
        </Text>
        <Button label="Close" onPress={onClose} style={{ marginTop: SPACING.md }} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.wrap}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12}>
            <IconSymbol name="xmark" size={22} color={theme.colors.textSecondary} />
          </Pressable>
          <Text
            style={{
              ...FONT.bold,
              color: theme.colors.textSecondary,
              fontSize: 14,
            }}
          >
            {localeStrings.progressTarget(index + 1, total)}
          </Text>
          <View style={{ width: 22 }} />
        </View>

        <View style={styles.titleBlock}>
          <Text
            style={{
              ...FONT.bold,
              color: theme.colors.sage,
              textTransform: "uppercase",
              letterSpacing: 1.5,
              fontSize: 11,
            }}
          >
            {localeStrings.titleNative}
          </Text>
          <Text
            style={{
              ...FONT.serif,
              color: theme.colors.accent,
              fontSize: 28,
              lineHeight: 34,
              marginTop: 4,
            }}
          >
            {localeStrings.titleTarget}
          </Text>
        </View>

        <View style={[styles.stemCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text variant="body" style={{ fontSize: 18, lineHeight: 26, ...FONT.regular }}>
            {current.stem}
          </Text>
        </View>

        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: theme.colors.surface,
              borderColor:
                checked && isCorrect === true
                  ? theme.colors.success
                  : checked && isCorrect === false
                  ? theme.colors.error
                  : theme.colors.border,
              color: theme.colors.text,
            },
          ]}
          value={answer}
          onChangeText={setAnswer}
          placeholder={localeStrings.placeholderTarget}
          placeholderTextColor={theme.colors.textSecondary}
          autoCapitalize="sentences"
          autoCorrect={true}
          returnKeyType="done"
          editable={!checked}
          onSubmitEditing={() => (!checked ? handleCheck() : handleNext())}
        />

        {current.hint && !checked && (
          <View style={[styles.hintRow]}>
            <IconSymbol name="lightbulb.fill" size={14} color={theme.colors.gold} />
            <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
              {localeStrings.hintPrefixTarget} · {localeStrings.hintPrefixNative}: {current.hint}
            </Text>
          </View>
        )}

        {checked && (
          <View
            style={[
              styles.feedback,
              {
                backgroundColor: isCorrect
                  ? theme.colors.sageSoft
                  : theme.colors.accentSoft,
                borderColor: isCorrect ? theme.colors.success : theme.colors.error,
              },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.sm }}>
              <IconSymbol
                name={isCorrect ? "checkmark.circle.fill" : "exclamationmark.circle.fill"}
                size={20}
                color={isCorrect ? theme.colors.success : theme.colors.error}
              />
              <Text
                style={{
                  ...FONT.bold,
                  color: isCorrect ? theme.colors.success : theme.colors.error,
                  fontSize: 15,
                }}
              >
                {isCorrect ? localeStrings.correctTarget : localeStrings.incorrectTarget}
              </Text>
            </View>
            {!isCorrect && (
              <Text
                style={{
                  marginTop: SPACING.xs,
                  fontSize: 17,
                  color: theme.colors.text,
                  ...FONT.medium,
                }}
              >
                {current.expected_response}
              </Text>
            )}
          </View>
        )}

        <View style={{ marginTop: SPACING.lg }}>
          <Button
            label={
              checked
                ? index + 1 >= prompts.length
                  ? `${localeStrings.finishTarget} · ${localeStrings.finishNative}`
                  : `${localeStrings.nextTarget} · ${localeStrings.nextNative}`
                : `${localeStrings.checkTarget} · ${localeStrings.checkNative}`
            }
            disabled={!checked && answer.trim().length === 0}
            onPress={checked ? handleNext : handleCheck}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    padding: SPACING.xl,
    paddingBottom: SPACING.xxl,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: SPACING.lg,
  },
  titleBlock: {
    alignItems: "center",
    marginBottom: SPACING.xl,
  },
  stemCard: {
    padding: SPACING.lg,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    marginBottom: SPACING.lg,
  },
  input: {
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 2,
    fontSize: 17,
    minHeight: 56,
  },
  hintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    marginTop: SPACING.sm,
  },
  feedback: {
    marginTop: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
});
