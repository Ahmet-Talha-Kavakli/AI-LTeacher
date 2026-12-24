import { useCallback, useEffect, useState } from "react";
import { DevSettings, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";
import { useTheme } from "@/hooks/use-theme";
import { api } from "@/lib/api";
import { SPACING, RADIUS, FONT } from "@/theme";

// Development-only navigator. Rendered from the root layout behind `__DEV__`,
// so release builds never include it. A small floating button opens a sheet
// listing every screen; pick one to jump there, use "Back" to pop.
// Deliberately not localized: it is a founder/dev tool, not product UI.

type Entry = { label: string; href: Href };
type Group = { title: string; entries: Entry[] };

const STATIC_GROUPS: Group[] = [
  {
    title: "Tabs",
    entries: [
      { label: "Learn", href: "/(tabs)/learn" },
      { label: "Practice", href: "/(tabs)/practice" },
      { label: "Tutor", href: "/(tabs)/tutor" },
      { label: "Leaders", href: "/(tabs)/leaderboard" },
      { label: "Profile", href: "/(tabs)/profile" },
    ],
  },
  {
    title: "Onboarding",
    entries: [
      { label: "Welcome", href: "/(onboarding)" },
      { label: "App language", href: "/(onboarding)/app-language" },
      { label: "Sign up", href: "/(onboarding)/sign-up" },
      { label: "Target language", href: "/(onboarding)/language" },
      { label: "Motivation", href: "/(onboarding)/motivation" },
      { label: "Placement quiz", href: "/(onboarding)/placement" },
      { label: "Placement result", href: "/(onboarding)/result" },
      { label: "Package select", href: "/(onboarding)/package-select" },
    ],
  },
  {
    title: "Screens",
    entries: [
      { label: "Tutor · text chat", href: "/tutor/chat" },
      { label: "Tutor · voice", href: "/tutor/voice" },
      { label: "Practice · drill", href: "/practice/drill" },
      { label: "Settings · app language", href: "/settings/app-language" },
      { label: "Dev · mascot picker", href: "/dev/mascot-picker" },
    ],
  },
];

type DashboardUnit = {
  id: string;
  title_i18n: Record<string, string>;
  order_index: number;
  status: string;
};

export function DevMenu() {
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [units, setUnits] = useState<DashboardUnit[] | null>(null);
  const [unitsError, setUnitsError] = useState<string | null>(null);

  // Units come from the same endpoint the Learn tab uses; failure (no
  // session, no active track) just hides the group.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api<{ units: DashboardUnit[] }>("/api/learn/dashboard")
      .then((res) => {
        if (!cancelled) setUnits(res.units ?? []);
      })
      .catch((err) => {
        if (!cancelled) setUnitsError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const go = useCallback(
    (href: Href) => {
      setOpen(false);
      // Let the modal dismiss before navigating so the stack animation is clean.
      setTimeout(() => router.push(href), 50);
    },
    [router]
  );

  const back = useCallback(() => {
    setOpen(false);
    if (router.canGoBack()) router.back();
  }, [router]);

  const replaceHome = useCallback(() => {
    setOpen(false);
    router.replace("/(tabs)/learn");
  }, [router]);

  const c = theme.colors;

  return (
    <>
      <View pointerEvents="box-none" style={[styles.fabWrap, { bottom: insets.bottom + 100 }]}>
        <Pressable
          accessibilityLabel="Developer menu"
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.fab,
            { backgroundColor: c.text, opacity: pressed ? 0.6 : 0.55 },
          ]}
        >
          <Text style={{ ...FONT.bold, color: c.background, fontSize: 11 }}>DEV</Text>
        </Pressable>
      </View>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { backgroundColor: c.background, paddingBottom: insets.bottom + SPACING.md }]}>
          <View style={styles.toolbar}>
            <ToolbarButton label="← Back" onPress={back} theme={theme} />
            <ToolbarButton label="Home" onPress={replaceHome} theme={theme} />
            <ToolbarButton label="Reload JS" onPress={() => DevSettings.reload()} theme={theme} />
            <ToolbarButton label="Close" onPress={() => setOpen(false)} theme={theme} />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: SPACING.lg }}>
            {STATIC_GROUPS.map((group) => (
              <GroupBlock key={group.title} title={group.title} theme={theme}>
                {group.entries.map((e) => (
                  <Row key={e.label} label={e.label} onPress={() => go(e.href)} theme={theme} />
                ))}
              </GroupBlock>
            ))}

            <GroupBlock title="Units (active track)" theme={theme}>
              {units === null && !unitsError ? (
                <Text variant="caption" color="textSecondary">Loading…</Text>
              ) : null}
              {unitsError ? (
                <Text variant="caption" color="textSecondary">Unavailable: {unitsError}</Text>
              ) : null}
              {units?.length === 0 ? (
                <Text variant="caption" color="textSecondary">No active track.</Text>
              ) : null}
              {units?.map((u) => (
                <Row
                  key={u.id}
                  label={`${u.order_index + 1}. ${u.title_i18n.en ?? u.title_i18n.tr ?? u.id}`}
                  hint={u.status}
                  onPress={() => go(`/unit/${u.id}`)}
                  theme={theme}
                />
              ))}
            </GroupBlock>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

function ToolbarButton({
  label,
  onPress,
  theme,
}: {
  label: string;
  onPress: () => void;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.toolbarButton,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Text variant="callout" style={{ ...FONT.bold }}>{label}</Text>
    </Pressable>
  );
}

function GroupBlock({
  title,
  theme,
  children,
}: {
  title: string;
  theme: ReturnType<typeof useTheme>;
  children: React.ReactNode;
}) {
  return (
    <View style={{ marginTop: SPACING.lg }}>
      <Text
        style={{
          ...FONT.bold,
          color: theme.colors.sage,
          fontSize: 11,
          letterSpacing: 1.2,
          textTransform: "uppercase",
          marginBottom: SPACING.xs,
        }}
      >
        {title}
      </Text>
      <View style={{ gap: 6 }}>{children}</View>
    </View>
  );
}

function Row({
  label,
  hint,
  onPress,
  theme,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.colors.surface, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Text variant="bodyMedium" style={{ flex: 1 }} numberOfLines={1}>{label}</Text>
      {hint ? <Text variant="caption" color="textSecondary">{hint}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fabWrap: { position: "absolute", right: SPACING.md },
  fab: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: {
    maxHeight: "80%",
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  toolbar: { flexDirection: "row", gap: SPACING.sm },
  toolbarButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
  },
});
