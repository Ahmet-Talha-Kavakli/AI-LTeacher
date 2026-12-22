import { useEffect, useRef, useState } from "react";
import { View, StyleSheet, Pressable, ActivityIndicator } from "react-native";
import { useAudioPlayer } from "expo-audio";

import { Text } from "@/components/ui/text";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { api } from "@/lib/api";
import type { Example } from "./types";

export function ExampleCard({
  example,
  theme,
  sourceLang: _sourceLang,
}: {
  example: Example;
  theme: ReturnType<typeof useTheme>;
  sourceLang: string;
}) {
  const translation = example.translation_i18n?.tr;
  const hasTranslation = !!translation && translation.trim() !== example.target.trim();

  const isSpeakerA = example.speaker === "A";
  const isSpeakerB = example.speaker === "B";
  const isConversation = isSpeakerA || isSpeakerB;

  const bubbleColor = isSpeakerB ? theme.colors.sage : theme.colors.accent;
  const bubbleSoftBg = isSpeakerB ? theme.colors.sageSoft : theme.colors.accentSoft;

  const avatarLabel =
    example.speaker_name?.charAt(0).toUpperCase() ?? example.speaker ?? "";
  const displayName =
    example.speaker_name ?? (isSpeakerA ? "Speaker A" : isSpeakerB ? "Speaker B" : "");

  // Audio playback via ElevenLabs TTS (cached in Supabase Storage on the backend).
  const player = useAudioPlayer();
  const audioUrlRef = useRef<string | null>(null);
  const [audioBusy, setAudioBusy] = useState<"idle" | "loading" | "playing">("idle");

  useEffect(() => {
    const sub = player.addListener("playbackStatusUpdate", (s) => {
      if (!s.playing && audioBusy === "playing") {
        setAudioBusy("idle");
      }
    });
    return () => sub.remove();
  }, [player, audioBusy]);

  async function handlePlay() {
    if (audioBusy === "playing") {
      player.pause();
      setAudioBusy("idle");
      return;
    }
    if (audioUrlRef.current) {
      player.play();
      setAudioBusy("playing");
      return;
    }
    setAudioBusy("loading");
    try {
      const res = await api<{ url: string }>("/api/tts", {
        method: "POST",
        body: JSON.stringify({ text: example.target, accent: "en-US" }),
      });
      audioUrlRef.current = res.url;
      player.replace({ uri: res.url });
      player.play();
      setAudioBusy("playing");
    } catch (err) {
      console.warn("tts failed", err);
      setAudioBusy("idle");
    }
  }

  const bubble = (
    <View style={{ width: isConversation ? "90%" : "100%" }}>
      {isConversation && (
        <View
          style={[
            styles.speakerChip,
            isSpeakerB && { justifyContent: "flex-end" },
          ]}
        >
          {isSpeakerB && (
            <Text
              variant="caption"
              style={{
                ...FONT.semibold,
                color: bubbleColor,
                textTransform: "uppercase",
                letterSpacing: 0.8,
                fontSize: 11,
              }}
            >
              {displayName}
            </Text>
          )}
          <View style={[styles.speakerAvatar, { backgroundColor: bubbleColor }]}>
            <Text
              variant="caption"
              style={{ color: "#FFFFFF", ...FONT.bold, fontSize: 11 }}
            >
              {avatarLabel}
            </Text>
          </View>
          {isSpeakerA && (
            <Text
              variant="caption"
              style={{
                ...FONT.semibold,
                color: bubbleColor,
                textTransform: "uppercase",
                letterSpacing: 0.8,
                fontSize: 11,
              }}
            >
              {displayName}
            </Text>
          )}
        </View>
      )}

      <View
        style={[
          styles.exampleCard,
          {
            borderColor: bubbleSoftBg,
            backgroundColor: theme.colors.background,
          },
          isSpeakerA && { borderLeftWidth: 4, borderLeftColor: bubbleColor },
          isSpeakerB && { borderRightWidth: 4, borderRightColor: bubbleColor },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              ...FONT.serifMedium,
              fontStyle: "italic",
              fontSize: 20,
              lineHeight: 26,
              color: theme.colors.text,
            }}
          >
            {example.target}
          </Text>

          {hasTranslation && (
            <Text
              style={{
                marginTop: 6,
                fontSize: 15,
                lineHeight: 20,
                color: theme.colors.textSecondary,
                ...FONT.medium,
              }}
            >
              {translation}
            </Text>
          )}

          <Pressable
            onPress={handlePlay}
            hitSlop={8}
            style={({ pressed }) => [
              styles.audioPlayRow,
              isSpeakerB && { justifyContent: "flex-end" },
              { opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <View
              style={[
                styles.audioPlayBtn,
                { backgroundColor: bubbleColor },
              ]}
            >
              {audioBusy === "loading" ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <IconSymbol
                  name={audioBusy === "playing" ? "pause.fill" : "play.fill"}
                  size={10}
                  color="#FFFFFF"
                />
              )}
            </View>
            <Text
              variant="caption"
              color="textSecondary"
              style={{ fontSize: 11, ...FONT.medium }}
            >
              {example.audio_hint ?? "listen"}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  if (isConversation) {
    return (
      <View
        style={{
          flexDirection: "row",
          justifyContent: isSpeakerA ? "flex-start" : "flex-end",
        }}
      >
        {bubble}
      </View>
    );
  }
  return bubble;
}

const styles = StyleSheet.create({
  speakerChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  speakerAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  exampleCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
  audioPlayRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: SPACING.sm,
  },
  audioPlayBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
});
