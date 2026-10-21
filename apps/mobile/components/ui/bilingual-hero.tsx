import { View, StyleSheet } from "react-native";
import { Text } from "@/components/ui/text";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { SPACING, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";

// Suno's signature title block.
//
// Rule: the target language (English — what the user is learning) is always
// the big, prominent, coral-serif line. The native language (Turkish — what
// the user reads to understand) is always the small, sage-green, uppercase
// label above it. Anything below (emoji + subtitle) stays centered.
//
// Use this for every "screen title" moment across the app so the visual
// language stays consistent and the learning-language stays the star.

export type BilingualHeroProps = {
  /** English (target language) — big, coral serif, centered. */
  targetTitle: string;
  /** Turkish (native language) — small, sage green, uppercase, centered. */
  nativeTitle: string;
  /** Optional descriptive subtitle paragraph rendered under the title. */
  subtitle?: string;
  /** Optional decorative emoji rendered under the title (or under the subtitle). */
  emoji?: string;
  /** When true, the emoji appears above the labels instead of below the title. */
  emojiPosition?: "above" | "below-title" | "below-subtitle";
  /** Fine-grained margin control at the top of the block. */
  marginTop?: number;
};

export function BilingualHero({
  targetTitle,
  nativeTitle,
  subtitle,
  emoji,
  emojiPosition = "below-title",
  marginTop = 0,
}: BilingualHeroProps) {
  const theme = useTheme();

  return (
    <View style={[styles.wrap, { marginTop }]}>
      {emoji && emojiPosition === "above" && (
        <View style={styles.emojiAbove}>
          <CustomEmoji code={emoji} size={64} />
        </View>
      )}

      <Text
        variant="caption"
        align="center"
        style={{
          color: theme.colors.sage,
          textTransform: "uppercase",
          letterSpacing: 1.5,
          fontSize: 12,
          ...FONT.bold,
        }}
      >
        {nativeTitle}
      </Text>

      <Text
        variant="display"
        align="center"
        style={{
          marginTop: SPACING.xs,
          color: theme.colors.accent,
          textAlign: "center",
          fontSize: 34,
          lineHeight: 40,
          letterSpacing: -0.5,
        }}
      >
        {targetTitle}
      </Text>

      {emoji && emojiPosition === "below-title" && (
        <View style={styles.emojiBelow}>
          <CustomEmoji code={emoji} size={64} />
        </View>
      )}

      {subtitle && (
        <Text
          variant="body"
          align="center"
          color="textSecondary"
          style={{
            marginTop: SPACING.md,
            fontSize: 16,
            lineHeight: 24,
          }}
        >
          {subtitle}
        </Text>
      )}

      {emoji && emojiPosition === "below-subtitle" && (
        <View style={styles.emojiBelow}>
          <CustomEmoji code={emoji} size={64} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "stretch",
    marginBottom: SPACING.xl,
  },
  emojiAbove: {
    alignItems: "center",
    marginBottom: SPACING.sm,
  },
  emojiBelow: {
    alignItems: "center",
    marginTop: SPACING.md,
  },
});
