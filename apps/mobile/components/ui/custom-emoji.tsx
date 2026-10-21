import { Image, StyleSheet, StyleProp, Text, View, ViewStyle } from "react-native";

// Suno's custom emoji set.
// Each entry maps a canonical unicode emoji (or a plain slug) to a rendered
// PNG asset in `assets/emoji/`. Same emoji everywhere in the app pulls the
// same file, so 💼 in the motivation card and 💼 in the pack card are
// visually identical.
//
// Rule: never render a native unicode emoji directly. Route every emoji
// through this component. If a subject isn't in the map yet, add it to
// `apps/web/scripts/gen-custom-emoji.mjs` first, generate the PNG, then
// register it here.

const EMOJI_MAP: Record<string, any> = {
  // Objects
  "💼": require("@/assets/emoji/briefcase.png"),
  "🎓": require("@/assets/emoji/graduation-cap.png"),
  "✈️": require("@/assets/emoji/airplane.png"),
  "🧳": require("@/assets/emoji/suitcase.png"),
  "🌍": require("@/assets/emoji/globe.png"),
  "🌎": require("@/assets/emoji/globe.png"),
  "🌏": require("@/assets/emoji/globe.png"),
  "💬": require("@/assets/emoji/chat-bubbles.png"),
  "🗨️": require("@/assets/emoji/chat-bubbles.png"),
  "🎬": require("@/assets/emoji/clapperboard.png"),
  "📚": require("@/assets/emoji/books-stack.png"),
  "📖": require("@/assets/emoji/books-stack.png"),
  "🎒": require("@/assets/emoji/backpack.png"),
  "🎧": require("@/assets/emoji/headphones.png"),
  "🤔": require("@/assets/emoji/thinking.png"),
  "👋": require("@/assets/emoji/waving-hand.png"),
  "✨": require("@/assets/emoji/sparkles.png"),

  // Register / tone icons
  "🎩": require("@/assets/emoji/top-hat.png"),
  "👕": require("@/assets/emoji/shirt.png"),
  "📝": require("@/assets/emoji/memo.png"),
  "🎉": require("@/assets/emoji/party.png"),
  "💡": require("@/assets/emoji/lightbulb.png"),

  // Stats + progression + feedback
  "🔥": require("@/assets/emoji/flame.png"),
  "⚡": require("@/assets/emoji/bolt.png"),
  "🏆": require("@/assets/emoji/trophy.png"),
  "👑": require("@/assets/emoji/crown.png"),
  "🥇": require("@/assets/emoji/medal-1st.png"),
  "❤️": require("@/assets/emoji/heart.png"),
  "❤": require("@/assets/emoji/heart.png"),
  "✅": require("@/assets/emoji/check-mark.png"),
  "❌": require("@/assets/emoji/cross-mark.png"),
  "⚠️": require("@/assets/emoji/warning.png"),
  "⚠": require("@/assets/emoji/warning.png"),
  "💎": require("@/assets/emoji/gem.png"),

  // Unit hero content — AI often uses these when generating unit intros
  "☕": require("@/assets/emoji/coffee.png"),
  "🗓️": require("@/assets/emoji/calendar.png"),
  "🗓": require("@/assets/emoji/calendar.png"),
  "📅": require("@/assets/emoji/calendar.png"),
  "🕒": require("@/assets/emoji/clock.png"),
  "🕐": require("@/assets/emoji/clock.png"),
  "⏰": require("@/assets/emoji/clock.png"),
  "💭": require("@/assets/emoji/thought-bubble.png"),
  "🍽️": require("@/assets/emoji/plate.png"),
  "🍽": require("@/assets/emoji/plate.png"),
  "🍴": require("@/assets/emoji/plate.png"),
  "🏙️": require("@/assets/emoji/city.png"),
  "🏙": require("@/assets/emoji/city.png"),
  "🌆": require("@/assets/emoji/city.png"),
  "🎨": require("@/assets/emoji/palette.png"),
  "🚗": require("@/assets/emoji/car.png"),
  "🚙": require("@/assets/emoji/car.png"),
  "🏠": require("@/assets/emoji/house.png"),
  "🏡": require("@/assets/emoji/house.png"),
  "🎯": require("@/assets/emoji/target.png"),

  // CEFR level plants — usable by unicode "seedling/etc" OR by their level slug
  "🌱": require("@/assets/emoji/level-a1.png"),
  "🌿": require("@/assets/emoji/level-a2.png"),
  "🌷": require("@/assets/emoji/level-b1.png"),
  "🌸": require("@/assets/emoji/level-b2.png"),
  "🌳": require("@/assets/emoji/level-c1.png"),

  // Slug aliases — for CEFR badges + any non-unicode subject we want to
  // call by name (Level A1 shows level-a1.png even when the code isn't 🌱).
  "level-a1": require("@/assets/emoji/level-a1.png"),
  "level-a2": require("@/assets/emoji/level-a2.png"),
  "level-b1": require("@/assets/emoji/level-b1.png"),
  "level-b2": require("@/assets/emoji/level-b2.png"),
  "level-c1": require("@/assets/emoji/level-c1.png"),
};

export type CustomEmojiProps = {
  /** Either a native unicode emoji ("🤔") or a slug ("level-a1"). */
  code: string;
  /**
   * Rendered size in points. Defaults to 40pt so it reads like a slightly-
   * scaled Apple emoji. Use 24pt inline, 40-56pt for hero moments, 96pt+
   * for level badges.
   */
  size?: number;
  /** Optional container style (margins, alignment). Not applied to the image. */
  style?: StyleProp<ViewStyle>;
  /** When true, the emoji sits inline with text (no wrapping View). */
  inline?: boolean;
};

export function CustomEmoji({
  code,
  size = 40,
  style,
  inline = false,
}: CustomEmojiProps) {
  const source = EMOJI_MAP[code];

  // Fallback: if we haven't generated a custom asset for this emoji yet,
  // render the native unicode at approximately the same visual size so the
  // layout doesn't collapse. This is a bug indicator — every emoji in the
  // app is supposed to route through the custom map.
  if (!source) {
    return (
      <View style={style}>
        <Text style={{ fontSize: size * 0.9, lineHeight: size }}>
          {code}
        </Text>
      </View>
    );
  }

  if (inline) {
    return (
      <Image
        source={source}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
    );
  }

  return (
    <View style={[styles.wrap, { width: size, height: size }, style]}>
      <Image
        source={source}
        style={styles.image}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  image: { width: "100%", height: "100%" },
});
