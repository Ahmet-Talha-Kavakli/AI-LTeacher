import { useState } from "react";
import { View, StyleSheet, Pressable, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import type { MotivationAnswer } from "@ailt/shared";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { useOnboardingStore } from "@/state/onboarding";

type Bubble = {
  code: MotivationAnswer;
  emoji: string;
  titleKey: string;
  subtitleKey: string;
};

// Motivation grid — each bubble uses a Suno custom emoji (transparent PNG,
// vibrant natural colors). The same emoji key surfaces the same illustration
// anywhere else in the app (package-select, learn tab, etc.) via CustomEmoji.
const BUBBLES: Bubble[] = [
  { code: "is",       emoji: "💼", titleKey: "motivation.is.title",       subtitleKey: "motivation.is.subtitle" },
  { code: "sinav",    emoji: "🎓", titleKey: "motivation.sinav.title",    subtitleKey: "motivation.sinav.subtitle" },
  { code: "seyahat",  emoji: "✈️", titleKey: "motivation.seyahat.title",  subtitleKey: "motivation.seyahat.subtitle" },
  { code: "yurtdisi", emoji: "🌍", titleKey: "motivation.yurtdisi.title", subtitleKey: "motivation.yurtdisi.subtitle" },
  { code: "gunluk",   emoji: "💬", titleKey: "motivation.gunluk.title",   subtitleKey: "motivation.gunluk.subtitle" },
  { code: "medya",    emoji: "🎬", titleKey: "motivation.medya.title",    subtitleKey: "motivation.medya.subtitle" },
  { code: "komple",   emoji: "📚", titleKey: "motivation.komple.title",   subtitleKey: "motivation.komple.subtitle" },
];

export default function MotivationScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const setMotivation = useOnboardingStore((s) => s.setMotivation);
  const language = useOnboardingStore((s) => s.language);
  const [selected, setSelected] = useState<MotivationAnswer | null>(null);

  // Guard: language must be chosen first
  if (!language) {
    return (
      <Screen>
        <Text variant="body">{t("motivation.needLanguageFirst")}</Text>
        <Button label={t("common.back")} onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BilingualHero
        targetTitle="Why are you learning?"
        nativeTitle="Neden öğreniyorsun?"
        subtitle="Sana uygun paketi önereceğiz — ama istediğini seçebilirsin."
        emoji="🤔"
      />

      <View style={styles.grid}>
        {BUBBLES.map((b) => {
          const isActive = selected === b.code;
          return (
            <Pressable
              key={b.code}
              onPress={() => setSelected(b.code)}
              style={({ pressed }) => [
                styles.bubble,
                {
                  backgroundColor: isActive ? theme.colors.accent : theme.colors.surface,
                  borderColor: isActive ? theme.colors.accent : theme.colors.border,
                  transform: [{ scale: pressed ? 0.97 : 1 }],
                },
              ]}
            >
              <View style={styles.emojiSlot}>
                <CustomEmoji code={b.emoji} size={64} />
              </View>
              <Text
                align="center"
                style={[
                  styles.bubbleTitle,
                  {
                    ...FONT.bold,
                    color: isActive ? "#FFFFFF" : theme.colors.text,
                  },
                ]}
              >
                {t(b.titleKey)}
              </Text>
              <Text
                align="center"
                style={[
                  styles.bubbleSubtitle,
                  {
                    color: isActive ? "rgba(255,255,255,0.85)" : theme.colors.textSecondary,
                  },
                ]}
              >
                {t(b.subtitleKey)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: SPACING.xl }}>
        <Button
          label={t("motivation.continue")}
          disabled={!selected}
          onPress={() => {
            if (!selected) return;
            setMotivation(selected);
            router.push("/(onboarding)/placement");
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.md,
    justifyContent: "space-between",
  },
  bubble: {
    width: "48%",
    minHeight: 168,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "flex-start",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.05,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 2 },
    }),
  },
  emojiSlot: {
    height: 72,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.xs,
  },
  bubbleTitle: {
    fontSize: 15,
    lineHeight: 18,
    marginBottom: 4,
  },
  bubbleSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    paddingHorizontal: 4,
  },
});
