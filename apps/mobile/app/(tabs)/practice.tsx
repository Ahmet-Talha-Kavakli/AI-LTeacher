import { View, StyleSheet, Alert } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { SPACING } from "@/theme";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useTheme } from "@/hooks/use-theme";

type ModeKey = "vocab" | "listen" | "speak" | "story";
type Mode = { id: ModeKey; icon: string; tint: "coral" | "sage" | "gold" | "sky" };
const QUICK_PRACTICE: Mode[] = [
  { id: "vocab",  icon: "book.fill",             tint: "coral" },
  { id: "listen", icon: "ear.fill",              tint: "sky" },
  { id: "speak",  icon: "mic.fill",              tint: "gold" },
  { id: "story",  icon: "books.vertical.fill",   tint: "sage" },
];

export default function PracticeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();

  function tintColors(tint: Mode["tint"]) {
    switch (tint) {
      case "coral": return { bg: theme.colors.accentSoft, fg: theme.colors.accent };
      case "sage":  return { bg: theme.colors.sageSoft,   fg: theme.colors.sage };
      case "gold":  return { bg: theme.colors.goldSoft,   fg: theme.colors.gold };
      case "sky":   return { bg: theme.colors.skySoft,    fg: theme.colors.sky };
    }
  }

  return (
    <Screen scroll>
      <BilingualHero
        targetTitle="Practice"
        nativeTitle="Pratik yap"
        subtitle={t("practice.subtitle")}
      />

      <Card variant="accent" style={{ marginBottom: SPACING.xl }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.md }}>
          <View style={[styles.trophyIcon, { backgroundColor: "rgba(255,255,255,0.22)" }]}>
            <IconSymbol name="trophy.fill" size={26} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="heading" color="white">{t("practice.onlineDuel")}</Text>
            <Text variant="caption" color="white" style={{ opacity: 0.85 }}>
              {t("practice.onlineDuelDesc")}
            </Text>
          </View>
        </View>
        <Button label={t("common.comingSoon")} disabled variant="secondary" style={{ marginTop: SPACING.lg }} />
      </Card>

      <Text
        align="center"
        style={{
          color: theme.colors.accent,
          textTransform: "uppercase",
          letterSpacing: 1.5,
          fontSize: 12,
          marginBottom: SPACING.md,
          fontWeight: "700",
        }}
      >
        QUICK PRACTICE · HIZLI PRATİK
      </Text>

      <View style={{ gap: SPACING.md }}>
        {QUICK_PRACTICE.map((p) => {
          const { bg, fg } = tintColors(p.tint);
          const isVocabReview = p.id === "vocab";
          return (
            <Card
              key={p.id}
              onPress={() => {
                if (isVocabReview) {
                  router.push("/practice/drill");
                  return;
                }
                Alert.alert(
                  t(`practice.modes.${p.id}.title`),
                  t("common.comingSoon"),
                  [{ text: t("common.close"), style: "cancel" }]
                );
              }}
            >
              <View style={styles.row}>
                <View style={[styles.icon, { backgroundColor: bg }]}>
                  <IconSymbol name={p.icon as any} size={24} color={fg} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMedium">{t(`practice.modes.${p.id}.title`)}</Text>
                  <Text variant="caption" color="textSecondary" style={{ marginTop: 2 }}>
                    {t(`practice.modes.${p.id}.desc`)}
                  </Text>
                </View>
                <IconSymbol name="chevron.right" size={20} color={theme.colors.textSecondary} />
              </View>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  trophyIcon: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
});
