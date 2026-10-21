import { useEffect, useState, useCallback } from "react";
import { View, StyleSheet, ActivityIndicator, RefreshControl, ScrollView } from "react-native";
import { Link, useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import i18next from "i18next";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { useTheme } from "@/hooks/use-theme";
import { SPACING, RADIUS, FONT } from "@/theme";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { api } from "@/lib/api";

// ---------------- Types ----------------

type ActiveTrack = {
  parent_type: "scenario_pack" | "cefr_level";
  parent_id: string;
  parent_title_i18n: Record<string, string>;
  language: string;
  track_code: "hedef" | "akademi";
};

type UnitRow = {
  id: string;
  title_i18n: Record<string, string>;
  concept_topic: string;
  order_index: number;
  estimated_duration_min: number;
  xp_reward: number;
  status: "locked" | "available" | "concept_done" | "quiz_passed" | "completed";
  quiz_score: number | null;
  quiz_attempts: number;
  completed_at: string | null;
};

type ProfileStats = {
  total_xp: number;
  current_streak: number;
  last_active_date: string | null;
};

// Compares the profile's last_active_date to today (local timezone) and
// returns "today" | "yesterday" | "gap_short" | "gap_long" | "never".
// gap_short = 2-6 days away, gap_long = 7+ days away.
function streakDayState(
  lastActive: string | null
): "today" | "yesterday" | "gap_short" | "gap_long" | "never" {
  if (!lastActive) return "never";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const [y, m, d] = lastActive.split("-").map((n) => parseInt(n, 10));
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return "never";
  const last = new Date(y, m - 1, d);
  last.setHours(0, 0, 0, 0);
  if (last.getTime() === today.getTime()) return "today";
  if (last.getTime() === yesterday.getTime()) return "yesterday";
  const gapMs = today.getTime() - last.getTime();
  const gapDays = Math.floor(gapMs / 86_400_000);
  return gapDays >= 7 ? "gap_long" : "gap_short";
}

function localized(i18n: Record<string, string>, lang: string): string {
  return i18n[lang] ?? i18n["en"] ?? Object.values(i18n)[0] ?? "";
}

// ---------------- Screen ----------------

export default function LearnScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const sourceLang = i18next.language || "tr";

  const [activeTrack, setActiveTrack] = useState<ActiveTrack | null>(null);
  const [units, setUnits] = useState<UnitRow[] | null>(null);
  const [profile, setProfile] = useState<ProfileStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [noActiveTrack, setNoActiveTrack] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await api<{
        active: ActiveTrack | null;
        units: UnitRow[];
        profile: ProfileStats;
      }>("/api/learn/dashboard");
      if (!res.active) {
        setNoActiveTrack(true);
        setUnits([]);
      } else {
        setActiveTrack(res.active);
        setUnits(res.units);
        setNoActiveTrack(false);
      }
      setProfile(res.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  // Load on mount + on tab focus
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

  // ---------------- Render ----------------

  if (error && !units) {
    return (
      <Screen>
        <Text variant="body" color="error">{t("learn.loadError")}</Text>
        <Text variant="caption" color="textSecondary" style={{ marginTop: SPACING.sm }}>
          {error}
        </Text>
      </Screen>
    );
  }

  if (units === null) {
    return (
      <Screen>
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
        </View>
      </Screen>
    );
  }

  if (noActiveTrack) {
    return (
      <Screen>
        <View style={styles.empty}>
          <IconSymbol name="book.closed.fill" size={64} color={theme.colors.textSecondary} />
          <Text variant="title" align="center" style={{ marginTop: SPACING.md }}>
            {t("learn.noActivePackTitle")}
          </Text>
          <Text
            variant="body"
            color="textSecondary"
            align="center"
            style={{ marginTop: SPACING.sm }}
          >
            {t("learn.noActivePackSubtitle")}
          </Text>
          <Link href="/(onboarding)/package-select" asChild>
            <Card variant="accent" style={{ marginTop: SPACING.lg }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.sm }}>
                <IconSymbol name="sparkles" size={20} color={"#FFFFFF"} />
                <Text variant="bodyMedium" color="white">
                  {t("learn.pickAPack")}
                </Text>
              </View>
            </Card>
          </Link>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.accent} />
        }
        contentContainerStyle={{ paddingBottom: SPACING.xl }}
      >
        {activeTrack && (
          <BilingualHero
            targetTitle={activeTrack.parent_title_i18n.en ?? localized(activeTrack.parent_title_i18n, "en")}
            nativeTitle={activeTrack.parent_title_i18n.tr ?? localized(activeTrack.parent_title_i18n, sourceLang)}
            subtitle={activeTrack.track_code === "hedef" ? t("learn.trackHedef") : t("learn.trackAkademi")}
            marginTop={SPACING.md}
          />
        )}

        {/* Stats strip — coral streak pill + gold XP pill, centered */}
        <View style={styles.statsPillRow}>
          <StatPill
            emoji="🔥"
            value={String(profile?.current_streak ?? 0)}
            label={t("profile.stats.streak")}
            theme={theme}
          />
          <StatPill
            emoji="⚡"
            value={String(profile?.total_xp ?? 0)}
            label={t("profile.stats.xp")}
            theme={theme}
          />
        </View>

        {units.length > 0 && (
          <PackProgress units={units} theme={theme} />
        )}

        {profile && (
          <StreakStatus
            currentStreak={profile.current_streak}
            lastActive={profile.last_active_date}
            theme={theme}
          />
        )}

        <View style={styles.sectionDivider} />

        <Text
          align="center"
          style={{
            ...FONT.bold,
            color: theme.colors.accent,
            textTransform: "uppercase",
            letterSpacing: 1.5,
            fontSize: 12,
            marginBottom: SPACING.md,
          }}
        >
          UNITS · ÜNİTELER
        </Text>

        <View style={{ gap: SPACING.md }}>
          {units.length === 0 && (
            <Text variant="body" color="textSecondary">{t("learn.noUnitsYet")}</Text>
          )}
          {units.map((unit) => {
            const locked = unit.status === "locked";
            const completed = unit.status === "completed" || unit.status === "quiz_passed";
            const iconName = completed ? "checkmark.circle.fill" : locked ? "lock.fill" : "play.fill";
            const iconBg = completed
              ? theme.colors.success
              : locked
              ? theme.colors.border
              : theme.colors.accent;
            const inner = (
              <Card style={{ opacity: locked ? 0.65 : 1 }}>
                <View style={styles.unitRow}>
                  <View style={[styles.unitIcon, { backgroundColor: iconBg }]}>
                    <IconSymbol name={iconName} size={20} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyMedium" numberOfLines={2}>
                      {localized(unit.title_i18n, sourceLang)}
                    </Text>
                    <Text variant="caption" color="textSecondary" style={{ marginTop: 2 }}>
                      {t("learn.unitMeta", {
                        min: unit.estimated_duration_min,
                        xp: unit.xp_reward,
                      })}
                    </Text>
                    {unit.quiz_score !== null && (
                      <Text
                        variant="caption"
                        color={(unit.quiz_score ?? 0) >= 0.6 ? "success" : "textSecondary"}
                        style={{ marginTop: 2 }}
                      >
                        {t("learn.quizScoreLabel", { pct: Math.round((unit.quiz_score ?? 0) * 100) })}
                      </Text>
                    )}
                  </View>
                </View>
              </Card>
            );
            if (locked) return <View key={unit.id}>{inner}</View>;
            return (
              <Link key={unit.id} href={`/unit/${unit.id}`} asChild>
                {inner}
              </Link>
            );
          })}
        </View>
      </ScrollView>
    </Screen>
  );
}

function Stat({ icon, value, color }: { icon: string; value: string; color: string }) {
  return (
    <View style={styles.stat}>
      <IconSymbol name={icon as any} size={16} color={color} />
      <Text variant="callout" style={{ marginLeft: 4 }}>{value}</Text>
    </View>
  );
}

// Streak status card. Shows nothing when the streak is already safe (last
// active today) or when there is no streak yet. Otherwise nudges the learner:
// - "yesterday": streak is alive but expires end-of-today → practice now.
// - "gap": streak was reset → welcome-back framing.
function StreakStatus({
  currentStreak,
  lastActive,
  theme,
}: {
  currentStreak: number;
  lastActive: string | null;
  theme: ReturnType<typeof useTheme>;
}) {
  const state = streakDayState(lastActive);
  if (state === "today" || state === "never") return null;
  // Only show the "in danger" version when there's actually a streak to lose.
  if (currentStreak <= 0 && state === "yesterday") return null;

  const isDanger = state === "yesterday" && currentStreak > 0;
  const isLongGap = state === "gap_long";
  const bg = isDanger ? theme.colors.accentSoft : theme.colors.sageSoft;
  const fg = isDanger ? theme.colors.accent : theme.colors.sage;
  const title = isDanger
    ? `${currentStreak} günlük serini kaybetme`
    : isLongGap
    ? "Hoş geldin! Kaldığın yerden devam"
    : "Tekrar başlamaya hazır mısın?";
  const body = isDanger
    ? "Bugün bir ünite bitir, ateş sönmesin."
    : isLongGap
    ? "Bir süredir görüşemedik. Kısa bir üniteyle ısınıp devam et."
    : "Serin sıfırlandı ama sen sıfırdan başlamıyorsun. Bir üniteyle canlan.";
  return (
    <View
      style={{
        marginTop: SPACING.md,
        padding: SPACING.md,
        borderRadius: RADIUS.lg,
        backgroundColor: bg,
        borderLeftColor: fg,
        borderLeftWidth: 4,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACING.md,
      }}
    >
      <CustomEmoji code={isDanger ? "🔥" : "✨"} size={32} />
      <View style={{ flex: 1 }}>
        <Text
          style={{
            ...FONT.bold,
            fontSize: 14,
            color: theme.colors.text,
          }}
        >
          {title}
        </Text>
        <Text
          variant="caption"
          color="textSecondary"
          style={{ marginTop: 2, fontSize: 12, lineHeight: 16 }}
        >
          {body}
        </Text>
      </View>
    </View>
  );
}

function PackProgress({
  units,
  theme,
}: {
  units: UnitRow[];
  theme: ReturnType<typeof useTheme>;
}) {
  const total = units.length;
  const done = units.filter(
    (u) => u.status === "completed" || u.status === "quiz_passed"
  ).length;
  const pct = total > 0 ? done / total : 0;
  const isFull = done === total && total > 0;
  return (
    <View style={{ marginTop: SPACING.lg }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 6,
        }}
      >
        <Text
          style={{
            ...FONT.bold,
            color: theme.colors.textSecondary,
            fontSize: 11,
            letterSpacing: 1.2,
            textTransform: "uppercase",
          }}
        >
          {done} / {total} · {isFull ? "PAKET TAMAMLANDI · COMPLETE" : "İLERLEME · PROGRESS"}
        </Text>
        <Text
          style={{
            ...FONT.bold,
            color: theme.colors.accent,
            fontSize: 13,
          }}
        >
          %{Math.round(pct * 100)}
        </Text>
      </View>
      <View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: theme.colors.border,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: "100%",
            width: `${pct * 100}%`,
            backgroundColor: isFull ? theme.colors.success : theme.colors.accent,
            borderRadius: 4,
          }}
        />
      </View>
    </View>
  );
}

function StatPill({
  emoji,
  value,
  label,
  theme,
}: {
  emoji: string;
  value: string;
  label: string;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View
      style={[
        styles.statPill,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
      ]}
    >
      <CustomEmoji code={emoji} size={22} />
      <Text
        style={{
          ...FONT.bold,
          fontSize: 18,
          color: theme.colors.text,
          marginLeft: 6,
        }}
      >
        {value}
      </Text>
      <Text
        style={{
          ...FONT.medium,
          fontSize: 11,
          color: theme.colors.textSecondary,
          marginLeft: 6,
          textTransform: "uppercase",
          letterSpacing: 0.8,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: SPACING.md },
  statsRow: { flexDirection: "row", gap: SPACING.md, marginTop: SPACING.xs },
  statsPillRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  statPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: "transparent",
    marginTop: SPACING.xl,
    marginBottom: SPACING.md,
  },
  stat: { flexDirection: "row", alignItems: "center" },
  unitRow: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  unitIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
