import { useEffect, useRef } from "react";
import { View, StyleSheet, Animated } from "react-native";

import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import type { QuizCompletePayload } from "./types";

export function CompleteView({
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

const styles = StyleSheet.create({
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
