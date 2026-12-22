import { useEffect, useState, useMemo } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import i18next from "i18next";
import * as Haptics from "expo-haptics";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { DrillPlayer, type DrillPayload } from "@/components/lesson/drill-player";
import { SPACING } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { api } from "@/lib/api";
import type {
  UnitPayload,
  QuizQuestion,
  PracticeItem,
  QuizCompletePayload,
  Phase,
} from "@/components/unit/types";
import { ProgressBar } from "@/components/unit/progress-bar";
import { ConceptView } from "@/components/unit/concept-view";
import { QuizView } from "@/components/unit/quiz-view";
import { PracticeView } from "@/components/unit/practice-view";
import { CompleteView } from "@/components/unit/complete-view";
import { sharedStyles } from "@/components/unit/styles";

// ---------------- Screen ----------------

export default function UnitPlayerScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { t } = useTranslation();
  const sourceLang = i18next.language || "tr";

  const [unit, setUnit] = useState<UnitPayload | null>(null);
  const [quiz, setQuiz] = useState<QuizQuestion[] | null>(null);
  const [practice, setPractice] = useState<PracticeItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [phase, setPhase] = useState<Phase>("concept");

  const [qIndex, setQIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [quizResult, setQuizResult] = useState<QuizCompletePayload | null>(null);

  // When set, a drill practice item overlays the screen full-screen. Cleared
  // once the learner closes or finishes.
  const [drillItem, setDrillItem] = useState<PracticeItem | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    api<UnitPayload>(`/api/units/${id}?source_language=${sourceLang}`)
      .then((res) => !cancelled && setUnit(res))
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [id, sourceLang]);

  useEffect(() => {
    if (phase !== "quiz" || quiz !== null || !id) return;
    api<{ questions: QuizQuestion[] }>(`/api/units/${id}/quiz`)
      .then((res) => setQuiz(res.questions))
      .catch((err) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, [phase, quiz, id]);

  useEffect(() => {
    if (phase !== "practice" || practice !== null || !id) return;
    api<{ items: PracticeItem[] }>(`/api/units/${id}/practice`)
      .then((res) => setPractice(res.items))
      .catch((err) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, [phase, practice, id]);

  const progressIndex = useMemo(() => {
    if (phase === "concept") return 0;
    if (phase === "quiz") return 1;
    return 2;
  }, [phase]);

  if (loadError && !unit) {
    return (
      <Screen>
        <View style={sharedStyles.center}>
          <IconSymbol name="exclamationmark.triangle.fill" size={48} color={theme.colors.error} />
          <Text variant="title" align="center" style={{ marginTop: SPACING.md }}>
            {t("unitPlayer.loadError")}
          </Text>
          <Text variant="caption" color="textSecondary" align="center" style={{ marginTop: SPACING.sm }}>
            {loadError}
          </Text>
        </View>
        <Button label={t("common.back")} onPress={() => router.back()} />
      </Screen>
    );
  }

  if (!unit) {
    return (
      <Screen>
        <View style={sharedStyles.center}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
          <Text variant="caption" color="textSecondary" style={{ marginTop: SPACING.md }}>
            {t("unitPlayer.loading")}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ProgressBar index={progressIndex} theme={theme} t={t} />

      {phase === "concept" && (
        <ConceptView
          titleI18n={unit.unit.title_i18n}
          rendered={unit.rendered_body}
          xpReward={unit.unit.xp_reward}
          durationMin={unit.variant.concept_duration_min}
          sourceLang={sourceLang}
          targetLang={unit.unit.language || "en"}
          onDone={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setPhase("quiz");
          }}
          onBack={() => router.back()}
          theme={theme}
          t={t}
        />
      )}

      {phase === "quiz" && (
        <QuizView
          quiz={quiz}
          qIndex={qIndex}
          selectedChoice={selectedChoice}
          revealed={revealed}
          correctCount={correctCount}
          sourceLang={sourceLang}
          theme={theme}
          t={t}
          onSelect={(idx) => setSelectedChoice(idx)}
          onReveal={() => {
            if (selectedChoice === null || !quiz) return;
            const q = quiz[qIndex];
            const isRight = selectedChoice === q.correct_index;
            if (isRight) setCorrectCount((c) => c + 1);
            void Haptics.notificationAsync(
              isRight
                ? Haptics.NotificationFeedbackType.Success
                : Haptics.NotificationFeedbackType.Warning
            );
            setRevealed(true);
          }}
          onNext={async () => {
            if (!quiz) return;
            if (qIndex + 1 < quiz.length) {
              setQIndex(qIndex + 1);
              setSelectedChoice(null);
              setRevealed(false);
              return;
            }
            const finalScore = correctCount / quiz.length;
            try {
              const res = await api<QuizCompletePayload>(
                `/api/units/${id}/complete-quiz`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    score: finalScore,
                    variant_used: unit.variant.variant_type,
                  }),
                }
              );
              setQuizResult(res);
              void Haptics.notificationAsync(
                res.passed
                  ? Haptics.NotificationFeedbackType.Success
                  : Haptics.NotificationFeedbackType.Warning
              );
              if (unit.practice_item_count > 0 && res.passed) {
                setPhase("practice");
              } else {
                setPhase("complete");
              }
            } catch (err) {
              setLoadError(err instanceof Error ? err.message : String(err));
            }
          }}
        />
      )}

      {phase === "practice" && (
        <PracticeView
          practice={practice}
          theme={theme}
          t={t}
          onFinish={() => setPhase("complete")}
          onOpenItem={(item) => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            if (item.item_type === "conversation_role") {
              // Open voice tutor in role-play mode
              router.push("/tutor/voice");
              return;
            }
            if (item.item_type === "drill") {
              setDrillItem(item);
              return;
            }
            // Reading / writing / listening — full players come in later batches
            Alert.alert(
              t("unitPlayer.practiceComingSoonTitle"),
              t("unitPlayer.practiceComingSoonBody"),
              [{ text: t("common.close"), style: "cancel" }]
            );
          }}
        />
      )}

      {drillItem && (
        <View style={StyleSheet.absoluteFill}>
          <DrillPlayer
            payload={drillItem.payload as unknown as DrillPayload}
            sourceLang={sourceLang}
            onClose={() => setDrillItem(null)}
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
                [{ text: "Tamam", onPress: () => setDrillItem(null) }],
                { cancelable: false }
              );
            }}
          />
        </View>
      )}

      {phase === "complete" && (
        <CompleteView
          quizResult={quizResult}
          onNext={() => {
            if (quizResult?.next_unit_id) {
              router.replace(`/unit/${quizResult.next_unit_id}`);
            } else {
              router.replace("/(tabs)/learn");
            }
          }}
          theme={theme}
          t={t}
        />
      )}
    </Screen>
  );
}
