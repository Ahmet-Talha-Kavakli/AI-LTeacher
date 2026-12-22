import type { Section, SectionV2 } from "./types";

export function normalizeSection(s: Section): SectionV2 {
  if ("blocks" in s) return s;
  return {
    heading: s.heading,
    blocks: [{ type: "paragraph", body: s.body }],
  };
}

// Bilingual title helper — returns { target, native } where:
//   - target is the language being LEARNED (always English in V1) — always big
//   - native is the learner's source language — always small, above, sage green;
//     null when source == target or the two strings are identical
export function bilingual(
  i18n: Record<string, string> | undefined,
  fallback: string | undefined,
  sourceLang: string,
  targetLang: string = "en"
): { target: string; native: string | null } {
  if (i18n && i18n[targetLang]) {
    const target = i18n[targetLang];
    const native = sourceLang !== targetLang ? (i18n[sourceLang] ?? null) : null;
    const cleanNative = native && native.trim() !== target.trim() ? native : null;
    return { target, native: cleanNative };
  }
  if (fallback) return { target: fallback, native: null };
  return { target: "", native: null };
}

export function localized(i18n: Record<string, string>, lang: string): string {
  return i18n[lang] ?? i18n["en"] ?? Object.values(i18n)[0] ?? "";
}

// Icons chosen for section headings by keyword. Falls back to sparkles.
export function iconForSection(heading: string): string {
  const h = heading.toLowerCase();
  if (/greet|hello|hi/.test(h)) return "hand.wave.fill";
  if (/name|introduc|myself/.test(h)) return "person.text.rectangle.fill";
  if (/formal|polite/.test(h)) return "text.bubble.fill";
  if (/informal|casual|street/.test(h)) return "bubble.left.and.bubble.right.fill";
  if (/weather|weekend/.test(h)) return "cloud.sun.fill";
  if (/wrap|end|close|goodbye|bye/.test(h)) return "hand.thumbsup.fill";
  if (/feel|emot/.test(h)) return "heart.fill";
  if (/plan|arrang/.test(h)) return "calendar";
  if (/cafe|order|food/.test(h)) return "cup.and.saucer.fill";
  if (/travel|hotel|direct/.test(h)) return "airplane";
  if (/apolog|cancel|sorry/.test(h)) return "hand.raised.fill";
  return "sparkles";
}
