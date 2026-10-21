// Suno now uses Apple system fonts (SF Pro for UI, New York serif for hero
// titles). Both are built into iOS — no bundled fonts, zero cold-start delay.
// This hook stays as a stable API so screens can still gate mount behind
// [loaded, error] tuples if we ever add non-system fonts back.

export function useAppFonts(): [boolean, Error | null] {
  return [true, null];
}
