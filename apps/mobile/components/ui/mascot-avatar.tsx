import { View, StyleSheet, Image } from "react-native";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useMascotStore, type MascotKey } from "@/state/mascot";
import { useTheme } from "@/hooks/use-theme";
import { RADIUS } from "@/theme";

// Renders Suno's mascot as a circular avatar. If the founder has picked a
// specific mascot via the dev-only picker, that portrait shows; otherwise a
// neutral placeholder icon appears on the accent circle. This component is
// the single source of truth for "Suno's face" across the app.

const SOURCES: Record<MascotKey, any> = {
  "teacher-young-woman": require("@/assets/illustrations/characters/teacher-young-woman.png"),
  "teacher-young-man": require("@/assets/illustrations/characters/teacher-young-man.png"),
  "mentor-older": require("@/assets/illustrations/characters/mentor-older.png"),
  "songbird": require("@/assets/illustrations/characters/songbird.png"),
  "fox": require("@/assets/illustrations/characters/fox.png"),
  "owl": require("@/assets/illustrations/characters/owl.png"),
  "bear-cub": require("@/assets/illustrations/characters/bear-cub.png"),
  "phoenix": require("@/assets/illustrations/characters/phoenix.png"),
  "dragon-baby": require("@/assets/illustrations/characters/dragon-baby.png"),
  "kitsune-nine-tails": require("@/assets/illustrations/characters/kitsune-nine-tails.png"),
  "star-sprite": require("@/assets/illustrations/characters/star-sprite.png"),
  "muse-figure": require("@/assets/illustrations/characters/muse-figure.png"),
};

export type MascotAvatarProps = {
  size?: number;
  /** Fallback SF Symbol name when no mascot is picked. */
  fallbackIcon?: string;
  /** Optional ring around the avatar. */
  ring?: boolean;
};

export function MascotAvatar({
  size = 96,
  fallbackIcon = "sparkles",
  ring = false,
}: MascotAvatarProps) {
  const chosen = useMascotStore((s) => s.chosen);
  const theme = useTheme();
  const source = chosen ? SOURCES[chosen] : null;

  const wrapStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderColor: theme.colors.accent,
    borderWidth: ring ? 3 : 0,
  } as const;

  if (source) {
    return (
      <View style={[styles.wrap, wrapStyle, { backgroundColor: theme.colors.surface }]}>
        <Image source={source} style={styles.image} resizeMode="cover" />
      </View>
    );
  }

  return (
    <View style={[styles.wrap, wrapStyle, { backgroundColor: theme.colors.accent }]}>
      <IconSymbol name={fallbackIcon as any} size={size * 0.42} color="#FFFFFF" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: RADIUS.pill,
  },
  image: { width: "100%", height: "100%" },
});
