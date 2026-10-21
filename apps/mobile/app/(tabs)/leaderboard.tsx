import { useCallback, useState } from "react";
import { View, StyleSheet, ActivityIndicator, RefreshControl, ScrollView } from "react-native";
import { useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { SPACING, RADIUS, FONT } from "@/theme";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { useTheme } from "@/hooks/use-theme";
import { api } from "@/lib/api";

type TopEntry = {
  rank: number;
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  total_xp: number;
  is_me: boolean;
};

type MeEntry = {
  id: string;
  xp: number;
  rank: number | null;
};

type LeaderboardPayload = {
  top: TopEntry[];
  me: MeEntry;
};

export default function LeaderboardScreen() {
  const theme = useTheme();
  const { t } = useTranslation();

  const [data, setData] = useState<LeaderboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<LeaderboardPayload>("/api/leaderboard/top?limit=20");
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  function medal(rank: number): { emoji: string | null } {
    switch (rank) {
      case 1: return { emoji: "👑" };
      case 2: return { emoji: "🥇" };
      case 3: return { emoji: "🏆" };
      default: return { emoji: null };
    }
  }

  const myEntry = data?.me;
  const myTopEntry = data?.top.find((e) => e.is_me);

  return (
    <Screen scroll={false}>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.accent} />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: SPACING.xl }}
      >
        <BilingualHero
          targetTitle="Leaderboard"
          nativeTitle="Sıralama"
          subtitle={t("leaderboard.subtitle")}
        />

        {error && !data && (
          <Text variant="caption" color="error" align="center" style={{ marginBottom: SPACING.md }}>
            {error}
          </Text>
        )}

        {!data && !error && (
          <View style={{ paddingVertical: SPACING.xl, alignItems: "center" }}>
            <ActivityIndicator color={theme.colors.accent} />
          </View>
        )}

        {myEntry && !myTopEntry && (
          <Card variant="accent" style={{ marginBottom: SPACING.lg }}>
            <View style={styles.row}>
              <View style={[styles.rankBubble, { backgroundColor: "rgba(255,255,255,0.24)" }]}>
                {myEntry.rank !== null ? (
                  <Text style={{ ...FONT.bold, color: "#FFFFFF", fontSize: 14 }}>
                    {myEntry.rank}
                  </Text>
                ) : (
                  <IconSymbol name="minus" size={16} color="#FFFFFF" />
                )}
              </View>
              <Text variant="bodyMedium" color="white" style={{ flex: 1 }}>
                {t("leaderboard.youLabel")}
                {myEntry.rank === null && ` · ${t("leaderboard.unrankedHint")}`}
              </Text>
              <Text variant="bodyMedium" color="white">
                {myEntry.xp.toLocaleString()} XP
              </Text>
            </View>
          </Card>
        )}

        {data && data.top.length === 0 && (
          <Card>
            <Text variant="body" color="textSecondary" align="center">
              {t("leaderboard.empty")}
            </Text>
          </Card>
        )}

        <View style={{ gap: SPACING.sm }}>
          {data?.top.map((entry) => (
            <Card
              key={entry.id}
              variant={entry.is_me ? "accent" : "surface"}
              style={entry.is_me ? { borderColor: theme.colors.accent, borderWidth: 2 } : undefined}
            >
              <Row entry={entry} medal={medal(entry.rank)} theme={theme} t={t} />
            </Card>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

function Row({
  entry,
  medal,
  theme,
  t,
}: {
  entry: TopEntry;
  medal: { emoji: string | null };
  theme: ReturnType<typeof useTheme>;
  t: (key: string) => string;
}) {
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.rankBubble,
          {
            backgroundColor: entry.is_me
              ? "rgba(255,255,255,0.24)"
              : theme.colors.surface,
          },
        ]}
      >
        {medal.emoji ? (
          <CustomEmoji code={medal.emoji} size={26} />
        ) : (
          <Text
            style={{
              ...FONT.bold,
              color: entry.is_me ? "#FFFFFF" : theme.colors.text,
              fontSize: 13,
            }}
          >
            {entry.rank}
          </Text>
        )}
      </View>
      <Text
        variant="bodyMedium"
        color={entry.is_me ? "white" : "text"}
        style={{ flex: 1 }}
        numberOfLines={1}
      >
        {entry.display_name}
        {entry.is_me ? ` · ${t("leaderboard.youSuffix").replace(/^\s+·\s+/, "")}` : ""}
      </Text>
      <Text
        variant="bodyMedium"
        color={entry.is_me ? "white" : "accent"}
      >
        {entry.total_xp.toLocaleString()} XP
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  rankBubble: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
