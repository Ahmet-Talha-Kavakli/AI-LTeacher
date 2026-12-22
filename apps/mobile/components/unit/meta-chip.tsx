import { View, StyleSheet } from "react-native";

import { Text } from "@/components/ui/text";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";

export function MetaChip({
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

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
});
