import { useEffect, useState } from "react";
import { View, StyleSheet, ActivityIndicator, Alert } from "react-native";
import { useRouter, Stack } from "expo-router";
import i18next from "i18next";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { DrillPlayer, type DrillPayload } from "@/components/lesson/drill-player";
import { SPACING, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { api, ApiError } from "@/lib/api";

type RandomDrillsPayload = {
  prompts: Array<{
    stem: string;
    expected_response: string;
    hint?: string;
    unit_id: string;
  }>;
  from_unit_count: number;
};

// Random-drills practice screen. Pulls up to 10 drill prompts from the user's
// completed units, weighted toward newly-passed ones, and hands them to the
// existing DrillPlayer. This is the first practice-tab mode that's actually
// wired end-to-end (Vocab review). Other modes still stub.

export default function PracticeDrillScreen() {
  const router = useRouter();
  const theme = useTheme();
  const sourceLang = i18next.language || "tr";
  const [payload, setPayload] = useState<DrillPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emptyReason, setEmptyReason] = useState<null | "no_units">(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api<RandomDrillsPayload>("/api/practice/random-drills?limit=10");
        if (cancelled) return;
        if (res.prompts.length === 0) {
          setEmptyReason("no_units");
          return;
        }
        setPayload({ prompts: res.prompts });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError) setError(err.message);
        else setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <Screen>
        <View style={styles.center}>
          <CustomEmoji code="⚠️" size={64} />
          <Text variant="title" align="center" style={{ marginTop: SPACING.md }}>
            Bir sorun oldu
          </Text>
          <Text variant="body" color="textSecondary" align="center" style={{ marginTop: SPACING.sm }}>
            {error}
          </Text>
        </View>
        <Button label="Geri dön" onPress={() => router.back()} />
      </Screen>
    );
  }

  if (emptyReason === "no_units") {
    return (
      <Screen>
        <View style={styles.center}>
          <CustomEmoji code="📚" size={72} />
          <Text
            variant="display"
            align="center"
            style={{
              marginTop: SPACING.md,
              fontSize: 28,
              lineHeight: 32,
              ...FONT.bold,
            }}
          >
            Önce bir ünite bitir
          </Text>
          <Text
            variant="body"
            color="textSecondary"
            align="center"
            style={{ marginTop: SPACING.md, lineHeight: 22 }}
          >
            Tekrar edecek bir şey olması için önce Learn sekmesinden bir ünitenin sınavını geçmen gerek.
          </Text>
        </View>
        <Button label="Learn'e git" onPress={() => router.replace("/(tabs)/learn")} />
      </Screen>
    );
  }

  if (!payload) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
          <Text variant="body" color="textSecondary" style={{ marginTop: SPACING.md }}>
            Alıştırmalar hazırlanıyor…
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "", headerShown: false }} />
      <DrillPlayer
        payload={payload}
        sourceLang={sourceLang}
        onClose={() => router.back()}
        onFinish={({ correct, total }) => {
          const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
          const emoji =
            pct === 100 ? "🎉" : pct >= 70 ? "🔥" : pct >= 40 ? "✨" : "💪";
          Alert.alert(
            `${emoji} ${correct} / ${total}`,
            pct === 100
              ? "Harika! Hepsini bildin."
              : pct >= 70
              ? "Çok iyi. Birkaçını daha görsen daha da oturur."
              : "Sorun değil — pratik oturtur.",
            [{ text: "Tamam", onPress: () => router.back() }],
            { cancelable: false }
          );
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
  },
});
