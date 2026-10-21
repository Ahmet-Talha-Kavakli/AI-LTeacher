import { useEffect, useMemo, useState } from "react";
import { View, StyleSheet, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import i18next from "i18next";
import type { MotivationAnswer } from "@ailt/shared";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { SPACING, RADIUS } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { useOnboardingStore } from "@/state/onboarding";
import { usePrimaryLanguage } from "@/hooks/use-primary-language";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";

// One canonical emoji per pack code. Custom emoji set means the professional
// pack shows the exact same briefcase you see in the "for work" motivation
// card — same subject, same art, same story.
const PACK_EMOJI: Record<string, string> = {
  profesyonel: "💼",
  yolcu: "🧳",
  sokak_dili: "💬",
  sinav_hazirlik: "🎓",
  akademi: "📚",
};

function packEmoji(code: string): string {
  return PACK_EMOJI[code] ?? "📚";
}

type ApiPackage = {
  track: "hedef" | "akademi";
  parent_type: "scenario_pack" | "cefr_level";
  id: string;
  code: string;
  title_i18n: Record<string, string>;
  description_i18n: Record<string, string>;
  order_index: number;
  recommended_for_motivations: MotivationAnswer[];
  meta: {
    target_duration_weeks?: number;
    unit_count_target?: number;
    cumulative_hours_estimate?: number;
  };
};

type PackagesResponse = { packages: ApiPackage[] };
type FinalizeResponse = {
  recommended_pack_id: string;
  selected_pack_id: string;
  first_unit_id: string | null;
};

function localizedTitle(i18n: Record<string, string>, sourceLang: string): string {
  return i18n[sourceLang] ?? i18n["en"] ?? Object.values(i18n)[0] ?? "";
}

export default function PackageSelectScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const sourceLang = i18next.language || "tr";

  const storeLanguage = useOnboardingStore((s) => s.language);
  const storeMotivation = useOnboardingStore((s) => s.motivation);
  const reset = useOnboardingStore((s) => s.reset);
  const session = useSession();
  const primary = usePrimaryLanguage(session?.user.id);
  // Language: onboarding store first (fresh onboarding), else fall back to
  // the user's primary_language (arrived here via Learn tab "no active pack" CTA).
  const language = storeLanguage ?? primary?.language ?? null;
  // Motivation: onboarding store first, else default 'komple' (learn end-to-end).
  const motivation = storeMotivation ?? "komple";

  const [packages, setPackages] = useState<ApiPackage[] | null>(null);
  const [selected, setSelected] = useState<ApiPackage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Fetch packages on mount
  useEffect(() => {
    let cancelled = false;
    api<PackagesResponse>("/api/packages/list")
      .then((res) => {
        if (cancelled) return;
        setPackages(res.packages);
        // Default select the first recommended one
        if (motivation) {
          const recommended = res.packages.find((p) =>
            p.recommended_for_motivations.includes(motivation)
          );
          if (recommended) setSelected(recommended);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [motivation]);

  const sortedPackages = useMemo(() => {
    if (!packages) return [];
    // Önerilen paketleri en üste, sonra track (hedef önce), sonra order_index
    return [...packages].sort((a, b) => {
      const aRec = motivation && a.recommended_for_motivations.includes(motivation) ? 0 : 1;
      const bRec = motivation && b.recommended_for_motivations.includes(motivation) ? 0 : 1;
      if (aRec !== bRec) return aRec - bRec;
      if (a.track !== b.track) return a.track === "hedef" ? -1 : 1;
      return a.order_index - b.order_index;
    });
  }, [packages, motivation]);

  async function handleContinue() {
    if (!selected) return;
    if (!language) {
      setError(t("packageSelect.needLanguage"));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api<FinalizeResponse>("/api/onboarding/finalize", {
        method: "POST",
        body: JSON.stringify({
          language,
          motivation,
          selected_pack_type: selected.parent_type,
          selected_pack_id: selected.id,
        }),
      });
      reset();
      // If the pack has a first unit ready, go straight into it. Else land on
      // learn tab.
      if (res.first_unit_id) {
        router.replace(`/unit/${res.first_unit_id}`);
      } else {
        router.replace("/(tabs)/learn");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  }

  if (error && !packages) {
    return (
      <Screen>
        <Text variant="body" color="error">{t("packageSelect.loadError")}</Text>
        <Text variant="caption" color="textSecondary" style={{ marginTop: SPACING.sm }}>
          {error}
        </Text>
        <Button label={t("common.retry")} onPress={() => router.replace("/(onboarding)/package-select")} />
      </Screen>
    );
  }

  if (!packages) {
    return (
      <Screen>
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BilingualHero
        targetTitle="Pick your pack"
        nativeTitle="Paketini seç"
        subtitle="Önerilenle başlayabilirsin — ama istediğini seçmekte özgürsün."
        emoji="🎒"
      />

      <View style={{ gap: SPACING.md }}>
        {sortedPackages.map((pkg) => {
          const isSelected = selected?.id === pkg.id;
          const isRecommended =
            motivation && pkg.recommended_for_motivations.includes(motivation);
          const trackLabel = pkg.track === "hedef" ? t("packageSelect.trackHedef") : t("packageSelect.trackAkademi");
          const durationLabel =
            pkg.track === "hedef"
              ? t("packageSelect.weeksLabel", { weeks: pkg.meta.target_duration_weeks })
              : t("packageSelect.hoursLabel", { hours: pkg.meta.cumulative_hours_estimate });

          return (
            <Card
              key={pkg.id}
              variant="surface"
              onPress={() => setSelected(pkg)}
              style={
                isSelected
                  ? { borderColor: theme.colors.accent, borderWidth: 2 }
                  : isRecommended
                  ? { borderColor: theme.colors.accent, borderWidth: 1, borderStyle: "dashed" }
                  : undefined
              }
            >
              <View style={styles.row}>
                <View style={styles.artWrap}>
                  <CustomEmoji code={packEmoji(pkg.code)} size={64} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.pillRow}>
                    <View
                      style={[
                        styles.pill,
                        { backgroundColor: pkg.track === "hedef" ? theme.colors.accent : theme.colors.sage },
                      ]}
                    >
                      <Text variant="caption" color="white" style={{ fontSize: 10 }}>
                        {trackLabel}
                      </Text>
                    </View>
                    {isRecommended && (
                      <View style={[styles.pill, { backgroundColor: theme.colors.gold }]}>
                        <Text variant="caption" color="white" style={{ fontSize: 10 }}>
                          {t("packageSelect.recommended")}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text variant="heading" style={{ marginTop: SPACING.xs }}>
                    {localizedTitle(pkg.title_i18n, sourceLang)}
                  </Text>
                  <Text
                    variant="caption"
                    color="textSecondary"
                    style={{ marginTop: SPACING.xs }}
                    numberOfLines={3}
                  >
                    {localizedTitle(pkg.description_i18n, sourceLang)}
                  </Text>
                  <Text variant="caption" color="textSecondary" style={{ marginTop: SPACING.xs }}>
                    {durationLabel}
                  </Text>
                </View>
                {isSelected && (
                  <IconSymbol name="checkmark.circle.fill" size={28} color={theme.colors.accent} />
                )}
              </View>
            </Card>
          );
        })}
      </View>

      {error && (
        <Text variant="caption" color="error" style={{ marginTop: SPACING.md }}>
          {error}
        </Text>
      )}

      <View style={{ marginTop: SPACING.xl, marginBottom: SPACING.xl }}>
        <Button
          label={t("packageSelect.continue")}
          disabled={!selected || submitting}
          onPress={handleContinue}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl },
  row: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.md },
  artWrap: {
    width: 72,
    height: 72,
    alignItems: "center",
    justifyContent: "center",
  },
  pillRow: { flexDirection: "row", gap: SPACING.xs, flexWrap: "wrap" },
  pill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
});
