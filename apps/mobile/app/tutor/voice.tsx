import { useEffect, useRef, useState } from "react";
import { View, StyleSheet, ActivityIndicator, Alert } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ConversationProvider, useConversation } from "@elevenlabs/react-native";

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

// Voice session lifecycle:
//
//   1. POST /api/tutor/voice-token — backend gates quota and mints a
//      short-lived ElevenLabs conversation token (the API key never ships).
//   2. startSession() opens the WebRTC conversation; onConnect flips the
//      screen to "live" and starts the duration timer.
//   3. Finish (or an agent/transport drop) → endSession(), then
//      POST /api/tutor/voice-end so the elapsed seconds are billed.

type VoiceTokenResponse = {
  conversationToken: string;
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
  return (
    <ConversationProvider>
      <VoiceSession />
    </ConversationProvider>
  );
}

function VoiceSession() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const session = useSession();
  const primary = usePrimaryLanguage(session?.user.id);
  const userId = session?.user.id;

  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const phaseRef = useRef<Phase>("loading");
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function transition(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function elapsedSeconds(): number {
    return startedAtRef.current ? Math.floor((Date.now() - startedAtRef.current) / 1000) : 0;
  }

  const conversation = useConversation({
    onConnect: () => {
      startedAtRef.current = Date.now();
      transition("live");
      timerRef.current = setInterval(() => setDurationSec(elapsedSeconds()), 1000);
    },
    onDisconnect: (details) => {
      // Agent hang-up or transport drop mid-session: bill what ran and leave.
      if (phaseRef.current === "live" && details.reason !== "user") void finishSession();
    },
    onError: (message) => {
      if (phaseRef.current === "ending") return;
      transition("error");
      setError(message);
    },
  });

  // Fetch a conversation token, then open the session.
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
        setRemainingSec(res.remainingSeconds);
        transition("connecting");
        conversation.startSession({ conversationToken: res.conversationToken, userId });
      } catch (err) {
        if (cancelled) return;
        transition("error");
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
    // conversation is intentionally not a dependency: its identity changes on
    // every status update and re-running this effect would mint a new token.
  }, [primary, userId, t]);

  // Leaving the screen by any route (Cancel, swipe-down) must close the call.
  useEffect(() => {
    return () => {
      try {
        conversation.endSession();
      } catch {
        // already closed
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function finishSession() {
    if (timerRef.current) clearInterval(timerRef.current);
    const billedSeconds = elapsedSeconds();
    transition("ending");
    conversation.endSession();
    try {
      await api("/api/tutor/voice-end", {
        method: "POST",
        body: JSON.stringify({ durationSeconds: billedSeconds, mode: "voice" }),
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
          { text: t("voiceTutor.finish"), style: "destructive", onPress: () => void finishSession() },
        ]
      );
    } else {
      void finishSession();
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
          {t("voiceTutor.title")}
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
