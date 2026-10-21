import { create } from "zustand";
import { persist, createJSONStorage, type StateStorage } from "zustand/middleware";
import { createMMKV } from "react-native-mmkv";

// All available mascot concept keys. Wired to files in
// apps/mobile/assets/illustrations/characters/<key>.png.
export const MASCOT_KEYS = [
  "teacher-young-woman",
  "teacher-young-man",
  "mentor-older",
  "songbird",
  "fox",
  "owl",
  "bear-cub",
  "phoenix",
  "dragon-baby",
  "kitsune-nine-tails",
  "star-sprite",
  "muse-figure",
] as const;

export type MascotKey = (typeof MASCOT_KEYS)[number];

type MascotState = {
  chosen: MascotKey | null;
  choose: (key: MascotKey) => void;
  clear: () => void;
};

const storage = createMMKV({ id: "suno-mascot" });

const mmkvStringStorage: StateStorage = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => {
    storage.set(key, value);
  },
  removeItem: (key) => {
    storage.remove(key);
  },
};

// Persists the chosen mascot across launches so the picker is one-shot.
// Once the user confirms in the morning, everywhere in the app can render
// the chosen mascot as Suno's face.
// Default = baby dragon. User picked this on 2026-07-16 and asked to keep it
// as default until further review. If the picker has never been touched,
// every MascotAvatar renders the dragon rather than the neutral fallback.
export const useMascotStore = create<MascotState>()(
  persist(
    (set) => ({
      chosen: "dragon-baby",
      choose: (key) => set({ chosen: key }),
      clear: () => set({ chosen: null }),
    }),
    {
      name: "suno-mascot-v1",
      storage: createJSONStorage(() => mmkvStringStorage),
    }
  )
);
