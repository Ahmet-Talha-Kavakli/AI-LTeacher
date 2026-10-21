import { useCallback, useState } from "react";
import { View, StyleSheet, Alert, ActivityIndicator, Image } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SPACING, RADIUS, FONT } from "@/theme";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { useTheme } from "@/hooks/use-theme";
import { signOut } from "@/lib/auth-actions";
import { useLocaleStore } from "@/state/locale";
import { getDeviceLanguage } from "@/lib/i18n";
import { api, ApiError } from "@/lib/api";

type RowKey =
  | "appLanguage"
  | "languageAndAccent"
  | "notifications"
  | "appearance"
  | "subscription"
  | "privacy"
  | "help";
type Row = {
  key: RowKey;
  icon: string;
  valueKey?: "on" | "system" | "free";
  onPress?: () => void;
};

type Me = {
  id: string;
  email: string | null;
  username: string;
  display_name: string;
  avatar_url: string | null;
  subscription_tier: "free" | "essentials" | "pro" | "concierge";
  stats: {
    total_xp: number;
    current_streak: number;
    longest_streak: number;
    rank: number | null;
    trophies: number;
  };
  primary_language: {
    language: string;
    accent: string;
    current_level: "A1" | "A2" | "B1" | "B2" | "C1";
  } | null;
};

export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const appLanguage = useLocaleStore((s) => s.appLanguage);
  const activeAppLang = appLanguage ?? getDeviceLanguage();

  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<Me>("/api/profile/me");
      setMe(res);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function handleSignOut() {
    try {
      await signOut();
      router.replace("/(onboarding)");
    } catch (err: any) {
      Alert.alert(t("profile.signOutFailedTitle"), err?.message ?? t("common.error"));
    }
  }

  const rows: Row[] = [
    {
      key: "appLanguage",
      icon: "character.book.closed.fill",
      onPress: () => router.push("/settings/app-language"),
    },
    { key: "languageAndAccent", icon: "globe" },
    { key: "notifications", icon: "bell.fill", valueKey: "on" },
    { key: "appearance", icon: "moon.fill", valueKey: "system" },
    { key: "subscription", icon: "creditcard.fill", valueKey: "free" },
    { key: "privacy", icon: "lock.fill" },
    { key: "help", icon: "questionmark.circle.fill" },
  ];

  const displayName = me?.display_name ?? me?.username ?? "…";
  const initial = displayName.trim().charAt(0).toUpperCase() || "?";
  const rankText =
    me?.stats.rank !== undefined && me?.stats.rank !== null
      ? `${t("profile.rankPrefix")}${me.stats.rank}`
      : t("profile.rankUnranked");
  const subscription = me?.subscription_tier ?? "free";

  return (
    <Screen scroll>
      <View style={styles.header}>
        {me?.avatar_url ? (
          <Image source={{ uri: me.avatar_url }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: theme.colors.accent }]}>
            <Text variant="display" color="white">{initial}</Text>
          </View>
        )}
        <Text variant="title" style={{ marginTop: SPACING.md }}>{displayName}</Text>
        <Text variant="caption" color="textSecondary">
          {me?.username ? `@${me.username}` : ""}
          {me?.username ? " · " : ""}
          {rankText}
        </Text>
        {me?.primary_language && (
          <View style={styles.levelChipRow}>
            <View
              style={[
                styles.levelChip,
                { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
              ]}
            >
              <Text
                style={{
                  ...FONT.bold,
                  fontSize: 13,
                  color: theme.colors.accent,
                  letterSpacing: 0.5,
                }}
              >
                {me.primary_language.current_level}
              </Text>
            </View>
            <Text
              variant="caption"
              color="textSecondary"
              style={{ marginLeft: SPACING.xs }}
            >
              {me.primary_language.language.toUpperCase()} · {me.primary_language.accent}
            </Text>
          </View>
        )}
      </View>

      {error && !me && (
        <Text variant="caption" color="error" align="center" style={{ marginBottom: SPACING.md }}>
          {error}
        </Text>
      )}

      {!me && !error && (
        <View style={{ alignItems: "center", paddingVertical: SPACING.xl }}>
          <ActivityIndicator color={theme.colors.accent} />
        </View>
      )}

      <View style={styles.statRow}>
        <StatBox
          label={t("profile.stats.xp")}
          value={String(me?.stats.total_xp ?? 0)}
          emoji="⚡"
          theme={theme}
        />
        <StatBox
          label={t("profile.stats.streak")}
          value={String(me?.stats.current_streak ?? 0)}
          emoji="🔥"
          theme={theme}
        />
        <StatBox
          label={t("profile.stats.trophies")}
          value={String(me?.stats.trophies ?? 0)}
          emoji="🏆"
          theme={theme}
        />
      </View>

      <Text
        style={{
          ...FONT.bold,
          color: theme.colors.accent,
          textTransform: "uppercase",
          letterSpacing: 1.5,
          fontSize: 12,
          marginTop: SPACING.xl,
          marginBottom: SPACING.md,
        }}
      >
        {t("profile.settingsTitle")}
      </Text>
      <View style={{ gap: SPACING.sm }}>
        {rows.map((row) => {
          const label = t(`profile.rows.${row.key}`);
          let value: string | null = null;
          if (row.key === "appLanguage") {
            value = activeAppLang === "tr" ? t("appLanguage.turkish") : t("appLanguage.english");
          } else if (row.key === "subscription") {
            value = t(`profile.values.${subscription}` as any, {
              defaultValue: subscription,
            });
          } else if (row.valueKey) {
            value = t(`profile.values.${row.valueKey}`);
          }
          return (
            <Card key={row.key} onPress={row.onPress}>
              <View style={styles.row}>
                <IconSymbol name={row.icon as any} size={20} color={theme.colors.accent} />
                <Text variant="bodyMedium" style={{ flex: 1 }}>{label}</Text>
                {value ? <Text variant="callout" color="textSecondary">{value}</Text> : null}
                <IconSymbol name="chevron.right" size={18} color={theme.colors.textSecondary} />
              </View>
            </Card>
          );
        })}
      </View>

      <View style={{ marginTop: SPACING.xxl, gap: SPACING.sm }}>
        <Text variant="caption" color="textSecondary" align="center">
          {t("profile.devMode")}
        </Text>
        <Button
          label="Pick Suno's face · Karakter seç"
          variant="secondary"
          onPress={() => router.push("/dev/mascot-picker")}
        />
        <Button
          label={t("profile.signOut")}
          variant="secondary"
          onPress={handleSignOut}
        />
      </View>
    </Screen>
  );
}

function StatBox({
  label,
  value,
  emoji,
  theme,
}: {
  label: string;
  value: string;
  emoji: string;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <Card style={{ flex: 1, alignItems: "center", padding: SPACING.md }}>
      <CustomEmoji code={emoji} size={30} />
      <Text
        style={{
          ...FONT.bold,
          fontSize: 20,
          color: theme.colors.text,
          marginTop: 4,
        }}
      >
        {value}
      </Text>
      <Text
        variant="caption"
        color="textSecondary"
        style={{ marginTop: 2, textTransform: "uppercase", letterSpacing: 0.8, fontSize: 10 }}
      >
        {label}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: "center", paddingVertical: SPACING.xl },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  levelChipRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: SPACING.sm,
  },
  levelChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
  },
  statRow: { flexDirection: "row", gap: SPACING.md, marginTop: SPACING.md },
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
});
