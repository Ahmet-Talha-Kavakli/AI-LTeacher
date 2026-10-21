import { ScrollView, StyleSheet, View, ViewProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@/hooks/use-theme";
import { SPACING } from "@/theme";

// The one-and-only page shell used across every screen. Guarantees:
// - Content never renders behind the dynamic island / notch (safe-area-context
//   properly reads the top inset — the built-in react-native SafeAreaView
//   does not on iPhone 14+).
// - Optional scroll variant hands the padding to the ScrollView's content so
//   the scrollbar hugs the physical edge.
// - Horizontal padding is uniform so vertical rhythm can be composed in-place.

type Props = ViewProps & {
  scroll?: boolean;
  padded?: boolean;
  /** Which edges to respect. Defaults to top+bottom+left+right; opt out per-screen. */
  edges?: Array<"top" | "right" | "bottom" | "left">;
};

export function Screen({
  children,
  scroll,
  padded = true,
  style,
  edges = ["top", "right", "bottom", "left"],
  ...rest
}: Props) {
  const theme = useTheme();
  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.colors.background }]}
      edges={edges}
    >
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[padded && styles.padded, style]}
          showsVerticalScrollIndicator={false}
          {...rest}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, padded && styles.padded, style]} {...rest}>
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  padded: { paddingHorizontal: SPACING.xl, paddingVertical: SPACING.lg },
});
