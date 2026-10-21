import { create } from "zustand";
import type {
  LanguageCode,
  AccentCode,
  PlacementAnswer,
  MotivationAnswer,
  CefrLevel,
} from "@ailt/shared";

interface OnboardingState {
  language: LanguageCode | null;
  accent: AccentCode | null;
  motivation: MotivationAnswer | null;
  answers: PlacementAnswer[];
  placementLevel: CefrLevel | null;
  setLanguage: (l: LanguageCode) => void;
  setAccent: (a: AccentCode) => void;
  setMotivation: (m: MotivationAnswer) => void;
  setAnswers: (a: PlacementAnswer[]) => void;
  setPlacementLevel: (l: CefrLevel) => void;
  reset: () => void;
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  language: null,
  accent: null,
  motivation: null,
  answers: [],
  placementLevel: null,
  setLanguage: (language) => set({ language }),
  setAccent: (accent) => set({ accent }),
  setMotivation: (motivation) => set({ motivation }),
  setAnswers: (answers) => set({ answers }),
  setPlacementLevel: (placementLevel) => set({ placementLevel }),
  reset: () =>
    set({
      language: null,
      accent: null,
      motivation: null,
      answers: [],
      placementLevel: null,
    }),
}));
