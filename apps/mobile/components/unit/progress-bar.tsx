import { View, StyleSheet } from "react-native";

import { Text } from "@/components/ui/text";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { SPACING, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";

export function ProgressBar({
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

const styles = StyleSheet.create({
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
});
