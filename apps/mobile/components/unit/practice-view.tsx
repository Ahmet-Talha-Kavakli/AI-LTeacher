import { View, StyleSheet, ScrollView, ActivityIndicator, Pressable } from "react-native";

import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import type { PracticeItem } from "./types";
import { sharedStyles } from "./styles";

export function PracticeView({
  practice,
  theme,
  t,
  onFinish,
  onOpenItem,
}: {
  practice: PracticeItem[] | null;
  theme: ReturnType<typeof useTheme>;
  t: any;
  onFinish: () => void;
  onOpenItem: (item: PracticeItem) => void;
}) {
  if (!practice) {
    return (
      <View style={sharedStyles.center}>
        <ActivityIndicator size="large" color={theme.colors.accent} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        <View style={styles.practiceHero}>
          <View
            style={[
              styles.practiceIconLg,
              { backgroundColor: theme.colors.accentSoft },
            ]}
          >
            <IconSymbol name="figure.walk" size={26} color={theme.colors.accent} />
          </View>
          <Text variant="title" style={{ marginTop: SPACING.md, ...FONT.bold }}>
            {t("unitPlayer.practiceTitle")}
          </Text>
          <Text
            variant="body"
            color="textSecondary"
            style={{ marginTop: SPACING.xs, lineHeight: 22 }}
          >
            {t("unitPlayer.practiceSubtitle")}
          </Text>
        </View>

        <View style={{ gap: SPACING.md, marginTop: SPACING.lg }}>
          {practice.map((item) => (
            <PracticeCard
              key={item.id}
              item={item}
              theme={theme}
              t={t}
              onPress={() => onOpenItem(item)}
            />
          ))}
        </View>
      </ScrollView>

      <View style={[sharedStyles.stickyCta, { backgroundColor: theme.colors.background }]}>
        <Button label={t("unitPlayer.finishUnit")} onPress={onFinish} />
      </View>
    </View>
  );
}

// ---------------- PracticeCard ----------------

function PracticeCard({
  item,
  theme,
  t,
  onPress,
}: {
  item: PracticeItem;
  theme: ReturnType<typeof useTheme>;
  t: any;
  onPress: () => void;
}) {
  const iconMap: Record<PracticeItem["item_type"], string> = {
    drill: "dumbbell.fill",
    conversation_role: "person.wave.2.fill",
    reading_task: "book.fill",
    writing_task: "pencil.and.outline",
    listening: "waveform",
  };
  return (
    <Pressable
      onPress={item.is_unlocked ? onPress : undefined}
      disabled={!item.is_unlocked}
      style={({ pressed }) => [
        styles.practiceCard,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: item.is_unlocked ? (pressed ? 0.85 : 1) : 0.55,
          transform: [{ scale: pressed && item.is_unlocked ? 0.985 : 1 }],
        },
      ]}
    >
      <View
        style={[
          styles.practiceIconSm,
          { backgroundColor: theme.colors.accentSoft },
        ]}
      >
        <IconSymbol
          name={iconMap[item.item_type] as any}
          size={20}
          color={theme.colors.accent}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="bodyMedium" style={{ ...FONT.semibold, fontSize: 16 }}>
          {t(`unitPlayer.practiceItemType.${item.item_type}`)}
        </Text>
        <Text
          variant="caption"
          color="textSecondary"
          style={{ marginTop: 3, lineHeight: 18 }}
        >
          {item.is_unlocked
            ? t(`unitPlayer.practiceItemDesc.${item.item_type}`)
            : t("unitPlayer.practiceLocked", { tier: item.required_tier })}
        </Text>
      </View>
      {!item.is_unlocked ? (
        <IconSymbol name="lock.fill" size={16} color={theme.colors.textSecondary} />
      ) : (
        <IconSymbol name="chevron.right" size={16} color={theme.colors.textSecondary} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  practiceHero: {
    marginBottom: SPACING.md,
  },
  practiceIconLg: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  practiceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
  practiceIconSm: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
