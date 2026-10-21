import { useEffect, useState } from "react";
import { View, StyleSheet, ActivityIndicator, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useOnboardingStore } from "@/state/onboarding";

// CEFR level tint palette. Uses Suno's editorial colors so a learner sees
// their level as a distinct chromatic identity: A1 sage (fresh start),
// A2 sky (building), B1 gold (real momentum), B2 coral (confident brand
// accent), C1 gold with a stronger glow (mastery).
const LEVEL_TINT: Record<string, "sage" | "sky" | "gold" | "accent"> = {
  A1: "sage",
  A2: "sky",
  B1: "gold",
  B2: "accent",
  C1: "accent",
};
import {
  CEFR_DESCRIPTIONS,
  type AccentCode,
  type CefrLevel,
  type LanguageCode,
  type PlacementSubmitResponse,
} from "@ailt/shared";
import { useSession } from "@/hooks/use-session";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";

const DEFAULT_ACCENT: Record<LanguageCode, AccentCode> = {
  en: "en-US",
  es: "es-ES",
  de: "de-DE",
};

// Offline fallback: if the server can't score, we default to A1 and let the
// learner retake later. The old fallback did "highest level with any single
// correct answer", which promoted random clickers to B1/C1 — so it lied.
// Better to be honestly conservative when we can't verify.
function scoreLocal(_answers: { questionId: string; answer: string }[]): CefrLevel {
  return "A1";
}

const LANG_DISPLAY: Record<LanguageCode, string> = {
  en: "English",
  es: "Español",
  de: "Deutsch",
};

export default function ResultScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const session = useSession();
  const answers = useOnboardingStore((s) => s.answers);
  const language = useOnboardingStore((s) => s.language);

  const setPlacementLevel = useOnboardingStore((s) => s.setPlacementLevel);
  const [level, setLevel] = useState<CefrLevel | null>(null);
  const [rationale, setRationale] = useState<string | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);
  const [guessedRandomly, setGuessedRandomly] = useState(false);

  useEffect(() => {
    if (!session?.user.id || !language || answers.length === 0) return;
    let cancelled = false;
    (async () => {
      let resolvedLevel: CefrLevel;
      let resolvedRationale: string | null = null;
      let fallback = false;
      let randomFlag = false;
      try {
        const res = await api<PlacementSubmitResponse & { flags?: { guessed_randomly?: boolean } }>(
          "/api/placement/submit",
          {
            method: "POST",
            body: JSON.stringify({ userId: session.user.id, language, answers }),
          }
        );
        if (cancelled) return;
        resolvedLevel = res.result.level;
        resolvedRationale = res.result.rationale;
        randomFlag = res.flags?.guessed_randomly === true;
      } catch (err) {
        if (cancelled) return;
        resolvedLevel = scoreLocal(answers);
        fallback = true;
        if (!(err instanceof ApiError)) {
          console.warn("placement submit failed", err);
        }
      }

      const accent = DEFAULT_ACCENT[language];
      const { error: upsertError } = await supabase
        .from("user_languages")
        .upsert(
          {
            user_id: session.user.id,
            language,
            accent,
            current_level: resolvedLevel,
            is_primary: true,
          },
          { onConflict: "user_id,language" },
        );
      if (upsertError) console.warn("user_languages upsert failed", upsertError);

      if (cancelled) return;
      setLevel(resolvedLevel);
      setPlacementLevel(resolvedLevel);
      setRationale(resolvedRationale);
      setUsedFallback(fallback);
      setGuessedRandomly(randomFlag);
    })();
    return () => {
      cancelled = true;
    };
  }, [session?.user.id, language, answers]);

  if (!level) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: SPACING.md }}>
          <ActivityIndicator color={theme.colors.accent} size="large" />
          <Text variant="bodyMedium" color="textSecondary">{t("result.evaluating")}</Text>
        </View>
      </Screen>
    );
  }

  const dailyMinutes = level === "A1" ? 10 : 15;
  const tintKey = LEVEL_TINT[level];
  const tintColor = theme.colors[tintKey];
  const tintSoftKey = `${tintKey}Soft` as keyof typeof theme.colors;
  const tintSoftColor = theme.colors[tintSoftKey] ?? theme.colors.accentSoft;

  return (
    <Screen>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <View style={styles.badgeShell}>
          {/* Outer soft ring for celebratory halo */}
          <View style={[styles.badgeHalo, { backgroundColor: tintSoftColor }]} />
          {/* Inner filled badge */}
          <View style={[styles.badgeCore, { backgroundColor: tintColor }]}>
            <Text
              style={{
                ...FONT.serifHeavy,
                color: "#FFFFFF",
                fontSize: level.length === 2 ? 68 : 60,
                lineHeight: level.length === 2 ? 72 : 64,
                letterSpacing: -1,
              }}
            >
              {level}
            </Text>
          </View>
        </View>

        <BilingualHero
          targetTitle={`Your level is ${level}`}
          nativeTitle={`Seviyen ${level}`}
          subtitle={rationale ?? CEFR_DESCRIPTIONS[level]}
          marginTop={SPACING.xl}
        />

        <Card variant="accent" style={{ marginTop: SPACING.md, width: "100%" }}>
          <View style={styles.row}>
            <IconSymbol name="sparkles" size={20} color={theme.colors.accent} />
            <Text variant="callout" style={{ flex: 1 }}>
              {t("result.dailyPathHint", { minutes: dailyMinutes })}
            </Text>
          </View>
          {usedFallback && (
            <Text variant="caption" color="textSecondary" style={{ marginTop: SPACING.sm }}>
              {t("result.offlineNotice")}
            </Text>
          )}
          {guessedRandomly && (
            <Text
              variant="caption"
              color="textSecondary"
              style={{ marginTop: SPACING.sm, fontStyle: "italic" }}
            >
              Cevaplar rastgele göründüğü için seni A1'den başlatıyoruz. İstediğinde testi yeniden alabilirsin.
            </Text>
          )}
        </Card>
      </View>

      <Button label={t("result.startLearning")} onPress={() => router.replace("/(onboarding)/package-select")} />
      {guessedRandomly && (
        <Button
          label="Testi tekrar al"
          variant="secondary"
          onPress={() => router.replace("/(onboarding)/placement")}
          style={{ marginTop: SPACING.sm }}
        />
      )}
      <Text variant="caption" color="textSecondary" align="center" style={{ marginTop: SPACING.sm }}>
        {t("result.lessonsWait", { langName: language ? LANG_DISPLAY[language] : "" })}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Level badge — no image, just a bold typographic chip on a colored halo.
  // Reads at a glance as an achievement (like a hallmark stamp) instead of
  // making the learner interpret a garden metaphor.
  badgeShell: {
    width: 220,
    height: 220,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeHalo: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    opacity: 0.55,
  },
  badgeCore: {
    width: 152,
    height: 152,
    borderRadius: 76,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.15,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 6 },
    }),
  },
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
});
