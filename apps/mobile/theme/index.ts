import { Platform } from "react-native";
import { COLORS, BRAND, type ThemeMode } from "@ailt/shared";

// Apple system fonts:
//   - Body / UI: SF Pro (iOS's default system font). On iOS we leave fontFamily
//     undefined and let the OS resolve to SF Pro Text (small) or SF Pro Display
//     (large) automatically per Apple's optical scaling.
//   - Serif display: New York — Apple's serif system font used in Books,
//     Fitness+, App Store editorial. Gives premium/editorial feel to hero
//     titles without breaking Apple-native ethos.
//
// On Android these fall back to Roboto (default) and Noto Serif via "serif"
// family — reasonable defaults.

const SERIF_FAMILY = Platform.OS === "ios" ? "New York" : "serif";

// FONT is now expressed as spreadable style fragments. Each entry can be
// spread into a StyleSheet definition to yield the correct family + weight.
// This lets a single spread carry both dimensions cleanly.
type FontFragment = {
  fontFamily?: string;
  fontWeight?: "400" | "500" | "600" | "700" | "800";
};

export const FONT = {
  regular: { fontWeight: "400" as const },
  medium: { fontWeight: "500" as const },
  semibold: { fontWeight: "600" as const },
  bold: { fontWeight: "700" as const },
  extrabold: { fontWeight: "800" as const },
  serifMedium: { fontFamily: SERIF_FAMILY, fontWeight: "500" as const },
  serif: { fontFamily: SERIF_FAMILY, fontWeight: "700" as const },
  serifHeavy: { fontFamily: SERIF_FAMILY, fontWeight: "800" as const },
} as const satisfies Record<string, FontFragment>;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

// Typography scale — hero titles use serif for premium feel; body/UI uses SF Pro.
export const TEXT = {
  // Serif display + title — used for hero unit names, complete screen, big moments
  display: { ...FONT.serifHeavy, fontSize: 34, lineHeight: 40, letterSpacing: -0.5 },
  title: { ...FONT.serif, fontSize: 28, lineHeight: 34, letterSpacing: -0.3 },
  // Sans headings + body — SF Pro
  heading: { ...FONT.semibold, fontSize: 22, lineHeight: 28 },
  body: { ...FONT.regular, fontSize: 17, lineHeight: 24 },
  bodyMedium: { ...FONT.medium, fontSize: 17, lineHeight: 24 },
  callout: { ...FONT.medium, fontSize: 15, lineHeight: 20 },
  caption: { ...FONT.regular, fontSize: 13, lineHeight: 18 },
  button: { ...FONT.semibold, fontSize: 17, lineHeight: 22 },
} as const;

export type Theme = {
  mode: ThemeMode;
  colors: (typeof COLORS)[ThemeMode];
};

export { COLORS, BRAND };
