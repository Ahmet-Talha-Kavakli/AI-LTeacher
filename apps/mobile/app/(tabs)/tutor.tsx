import { View, StyleSheet } from "react-native";
import { Link } from "expo-router";
import { useTranslation } from "react-i18next";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { SPACING } from "@/theme";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useTheme } from "@/hooks/use-theme";

type ModeKey = "text" | "voice" | "video";
type Mode = {
  id: ModeKey;
  icon: string;
  route: "/tutor/chat" | "/tutor/voice";
  tint: "coral" | "sage" | "sky";
};
const MODES: Mode[] = [
  { id: "text",  icon: "text.bubble.fill", route: "/tutor/chat",  tint: "coral" },
  { id: "voice", icon: "mic.fill",         route: "/tutor/voice", tint: "sky" },
  { id: "video", icon: "video.fill",       route: "/tutor/voice", tint: "sage" },
];

export default function TutorScreen() {
  const theme = useTheme();
  const { t } = useTranslation();

  function tintColors(tint: Mode["tint"]) {
    switch (tint) {
      case "coral": return { bg: theme.colors.accent,  ring: theme.colors.accentSoft };
      case "sky":   return { bg: theme.colors.sky,     ring: theme.colors.skySoft };
      case "sage":  return { bg: theme.colors.sage,    ring: theme.colors.sageSoft };
    }
  }

  return (
    <Screen scroll>
      <BilingualHero
        targetTitle="Your AI Tutor"
        nativeTitle="Yapay zeka öğretmenin"
        subtitle={t("tutorTab.subtitle")}
      />

      <View style={{ gap: SPACING.md }}>
        {MODES.map((m) => {
          const { bg } = tintColors(m.tint);
          return (
            <Link key={m.id} href={m.route} asChild>
              <Card>
                <View style={styles.row}>
                  <View style={[styles.icon, { backgroundColor: bg }]}>
                    <IconSymbol name={m.icon as any} size={24} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="heading">{t(`tutorTab.modes.${m.id}.title`)}</Text>
                    <Text variant="caption" color="textSecondary" style={{ marginTop: 2 }}>
                      {t(`tutorTab.modes.${m.id}.desc`)}
                    </Text>
                  </View>
                  <IconSymbol name="chevron.right" size={20} color={theme.colors.textSecondary} />
                </View>
              </Card>
            </Link>
          );
        })}
      </View>

      <Card variant="accent" style={{ marginTop: SPACING.xl }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.md }}>
          <IconSymbol name="sparkles" size={20} color="#FFFFFF" />
          <View style={{ flex: 1 }}>
            <Text variant="bodyMedium" color="white">{t("tutorTab.accentCard.title")}</Text>
            <Text variant="caption" color="white" style={{ marginTop: 2, opacity: 0.85 }}>
              {t("tutorTab.accentCard.subtitle")}
            </Text>
          </View>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
