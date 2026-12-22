import { useEffect, useRef, useState } from "react";
import { View, StyleSheet, ActivityIndicator, Alert } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { MascotAvatar } from "@/components/ui/mascot-avatar";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { api, ApiError } from "@/lib/api";
import { usePrimaryLanguage } from "@/hooks/use-primary-language";
import { useSession } from "@/hooks/use-session";

// Voice session lifecycle (Batch D scaffolding):
//
//   1. Fetch signed URL from /api/tutor/voice-token (backend gates quota,
//      returns ElevenLabs signed conversation URL + agent_id).
//   2. Show a "connecting" state, then a live "listening" state with a
//      duration timer.
//   3. TODO (V1.1): connect to ElevenLabs Conversational SDK using the
//      signed URL. That requires installing @elevenlabs/react-native and
//      rebuilding the dev-client (native module). For now we simulate the
//      session so backend + UI + timer + voice-end reporting work.
//   4. On Finish: report duration to /api/tutor/voice-end so it's billed.

type VoiceTokenResponse = {
  signedUrl: string;
  expiresAt: string;
  agentId: string;
  remainingSeconds: number;
};

type Phase = "loading" | "connecting" | "live" | "ending" | "error";

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export default function VoiceTutorScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const session = useSession();
  const primary = usePrimaryLanguage(session?.user.id);

  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const agentIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Fetch signed URL on mount
  const userId = session?.user.id;
  useEffect(() => {
    if (!primary || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await api<VoiceTokenResponse>("/api/tutor/voice-token", {
          method: "POST",
          body: JSON.stringify({
            language: primary.language,
            accent: primary.accent,
            userId,
            level: primary.level,
          }),
        });
        if (cancelled) return;
        agentIdRef.current = res.agentId;
        setRemainingSec(res.remainingSeconds);
        setPhase("connecting");
        // Simulate connection setup — real SDK would open WebSocket here
        setTimeout(() => {
          if (cancelled) return;
          setPhase("live");
          startedAtRef.current = Date.now();
          timerRef.current = setInterval(() => {
            if (startedAtRef.current) {
              const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
              setDurationSec(elapsed);
            }
          }, 1000);
        }, 800);
      } catch (err) {
        if (cancelled) return;
        setPhase("error");
        if (err instanceof ApiError) {
          const body = err.body as { error?: string; cap?: number } | null;
          if (err.status === 402) {
            setError(t("voiceTutor.quotaExceeded", { cap: body?.cap }));
          } else if (err.status === 429) {
            setError(t("voiceTutor.rateLimit"));
          } else {
            setError(t("voiceTutor.startFailed"));
          }
        } else {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [primary, userId, t]);

  async function endSession() {
    if (timerRef.current) clearInterval(timerRef.current);
    setPhase("ending");
    try {
      await api("/api/tutor/voice-end", {
        method: "POST",
        body: JSON.stringify({ durationSeconds: durationSec, mode: "voice" }),
      });
    } catch (err) {
      console.warn("voice-end failed", err);
    }
    router.back();
  }

  function handleFinishPress() {
    if (durationSec > 0 && phase === "live") {
      Alert.alert(
        t("voiceTutor.finishConfirmTitle"),
        t("voiceTutor.finishConfirmBody", { duration: formatDuration(durationSec) }),
        [
          { text: t("common.cancel"), style: "cancel" },
          { text: t("voiceTutor.finish"), style: "destructive", onPress: endSession },
        ]
      );
    } else {
      void endSession();
    }
  }

  if (phase === "error") {
    return (
      <Screen>
        <View style={styles.center}>
          <IconSymbol name="exclamationmark.triangle.fill" size={64} color={theme.colors.textSecondary} />
          <Text variant="title" align="center" style={{ marginTop: SPACING.md }}>
            {t("voiceTutor.errorTitle")}
          </Text>
          <Text variant="body" color="textSecondary" align="center" style={{ marginTop: SPACING.sm }}>
            {error ?? t("common.error")}
          </Text>
        </View>
        <Button label={t("common.back")} onPress={() => router.back()} />
      </Screen>
    );
  }

  if (phase === "loading" || phase === "connecting") {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
          <Text variant="body" color="textSecondary" style={{ marginTop: SPACING.md }}>
            {phase === "loading" ? t("voiceTutor.preparingSession") : t("voiceTutor.connecting")}
          </Text>
        </View>
        <Button label={t("common.cancel")} variant="ghost" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.center}>
        <MascotAvatar size={168} fallbackIcon="mic.fill" ring />
        <Text
          style={{
            ...FONT.bold,
            color: theme.colors.sage,
            textTransform: "uppercase",
            letterSpacing: 1.5,
            fontSize: 11,
            marginTop: SPACING.xl,
          }}
        >
          CANLI SOHBET
        </Text>
        <Text
          style={{
            ...FONT.serif,
            color: theme.colors.accent,
            fontSize: 30,
            lineHeight: 36,
            marginTop: 4,
          }}
        >
          {t("voiceTutor.liveTitle")}
        </Text>
        <Text
          style={{
            marginTop: SPACING.lg,
            fontVariant: ["tabular-nums"],
            fontSize: 44,
            ...FONT.bold,
            color: theme.colors.text,
          }}
        >
          {formatDuration(durationSec)}
        </Text>
        {remainingSec !== null && (
          <Text variant="caption" color="textSecondary" style={{ marginTop: SPACING.xs }}>
            {t("voiceTutor.remainingHint", { min: Math.floor(remainingSec / 60) })}
          </Text>
        )}
        <Text
          variant="caption"
          color="textSecondary"
          align="center"
          style={{ marginTop: SPACING.lg, paddingHorizontal: SPACING.xl }}
        >
          {t("voiceTutor.scaffoldNote")}
        </Text>
      </View>

      <Button
        label={phase === "ending" ? t("voiceTutor.ending") : t("voiceTutor.finish")}
        variant="secondary"
        disabled={phase === "ending"}
        onPress={handleFinishPress}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl },
});
