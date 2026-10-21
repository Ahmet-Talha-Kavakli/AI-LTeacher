import { useMemo } from "react";
import { View, StyleSheet, Image, Pressable, ImageSourcePropType, Platform } from "react-native";
import { useRouter, Stack } from "expo-router";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { Button } from "@/components/ui/button";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { MASCOT_KEYS, useMascotStore, type MascotKey } from "@/state/mascot";

// Dev-only screen. Shows the 12 mascot concepts side-by-side so the founder
// can pick Suno's face in the morning. Every concept has an Imagen-4 portrait
// already generated in apps/mobile/assets/illustrations/characters/<key>.png.
//
// Category groupings help the eye scan — humans, animals, mythic — but any
// concept can be picked; there's no track locking.

type Category = "humans" | "animals" | "mythic";
type Entry = {
  key: MascotKey;
  category: Category;
  labelEn: string;
  labelTr: string;
  vibeEn: string;
  vibeTr: string;
  source: ImageSourcePropType;
};

const ENTRIES: Entry[] = [
  { key: "teacher-young-woman",  category: "humans",  labelEn: "Young Teacher",     labelTr: "Genç Öğretmen",           vibeEn: "warm, professional",  vibeTr: "sıcak, profesyonel",   source: require("@/assets/illustrations/characters/teacher-young-woman.png") },
  { key: "teacher-young-man",    category: "humans",  labelEn: "Young Teacher",     labelTr: "Genç Öğretmen (E)",       vibeEn: "warm, casual",        vibeTr: "sıcak, samimi",         source: require("@/assets/illustrations/characters/teacher-young-man.png") },
  { key: "mentor-older",         category: "humans",  labelEn: "Elder Mentor",      labelTr: "Yaşlı Mentor",            vibeEn: "wise, kind",          vibeTr: "bilge, iyi kalpli",     source: require("@/assets/illustrations/characters/mentor-older.png") },
  { key: "songbird",             category: "animals", labelEn: "Songbird",          labelTr: "Ötücü Kuş",              vibeEn: "sweet, musical",      vibeTr: "tatlı, müzikal",        source: require("@/assets/illustrations/characters/songbird.png") },
  { key: "fox",                  category: "animals", labelEn: "Fox",               labelTr: "Tilki",                   vibeEn: "clever, playful",     vibeTr: "kurnaz, oyuncu",        source: require("@/assets/illustrations/characters/fox.png") },
  { key: "owl",                  category: "animals", labelEn: "Owl",               labelTr: "Baykuş",                  vibeEn: "wise, observant",     vibeTr: "bilge, dikkatli",       source: require("@/assets/illustrations/characters/owl.png") },
  { key: "bear-cub",             category: "animals", labelEn: "Bear Cub",          labelTr: "Ayı Yavrusu",             vibeEn: "cozy, encouraging",   vibeTr: "sıcak, cesaretlendirici", source: require("@/assets/illustrations/characters/bear-cub.png") },
  { key: "phoenix",              category: "mythic",  labelEn: "Phoenix",           labelTr: "Anka",                    vibeEn: "graceful, mythic",    vibeTr: "zarif, efsanevi",       source: require("@/assets/illustrations/characters/phoenix.png") },
  { key: "dragon-baby",          category: "mythic",  labelEn: "Baby Dragon",       labelTr: "Yavru Ejder",             vibeEn: "cute, spirited",      vibeTr: "sevimli, ateşli",       source: require("@/assets/illustrations/characters/dragon-baby.png") },
  { key: "kitsune-nine-tails",   category: "mythic",  labelEn: "Kitsune",           labelTr: "Kitsune (Ruh Tilkisi)",   vibeEn: "elegant, serene",     vibeTr: "zarif, huzurlu",        source: require("@/assets/illustrations/characters/kitsune-nine-tails.png") },
  { key: "star-sprite",          category: "mythic",  labelEn: "Star Sprite",       labelTr: "Yıldız Perisi",           vibeEn: "wonderous, uplifting",vibeTr: "hayret dolu, yükseltici", source: require("@/assets/illustrations/characters/star-sprite.png") },
  { key: "muse-figure",          category: "mythic",  labelEn: "Muse",              labelTr: "İlham Perisi",            vibeEn: "ethereal, guiding",   vibeTr: "kutsal, rehber",         source: require("@/assets/illustrations/characters/muse-figure.png") },
];

// Sanity — must stay in lockstep with state/mascot.MASCOT_KEYS
const _sanityKeys = new Set(MASCOT_KEYS);
for (const e of ENTRIES) if (!_sanityKeys.has(e.key)) throw new Error(`unknown mascot key: ${e.key}`);

export default function MascotPickerScreen() {
  const theme = useTheme();
  const router = useRouter();
  const chosen = useMascotStore((s) => s.chosen);
  const choose = useMascotStore((s) => s.choose);

  const groups = useMemo(() => {
    return {
      humans: ENTRIES.filter((e) => e.category === "humans"),
      animals: ENTRIES.filter((e) => e.category === "animals"),
      mythic: ENTRIES.filter((e) => e.category === "mythic"),
    } as Record<Category, Entry[]>;
  }, []);

  return (
    <>
      <Stack.Screen options={{ title: "", headerShown: false }} />
      <Screen scroll>
        <BilingualHero
          targetTitle="Pick Suno's face"
          nativeTitle="Suno'nun yüzünü seç"
          subtitle="Öğretmenimizin görünen kimliği bu olacak. Sen sabah karar ver, seçtiğinden farklı ifadeler + duruşlar üretirim."
          emoji="✨"
        />

        <CategorySection
          title="Humans · İnsanlar"
          entries={groups.humans}
          chosen={chosen}
          onPick={choose}
          theme={theme}
        />
        <CategorySection
          title="Animals · Hayvanlar"
          entries={groups.animals}
          chosen={chosen}
          onPick={choose}
          theme={theme}
        />
        <CategorySection
          title="Mythic · Doğaüstü Varlıklar"
          entries={groups.mythic}
          chosen={chosen}
          onPick={choose}
          theme={theme}
        />

        <View style={{ marginTop: SPACING.xl, gap: SPACING.sm }}>
          {chosen && (
            <Text variant="caption" color="textSecondary" align="center">
              Seçili: {ENTRIES.find((e) => e.key === chosen)?.labelTr}
            </Text>
          )}
          <Button
            label={chosen ? "Bu karakteri onayla" : "Bir karakter seç"}
            disabled={!chosen}
            onPress={() => router.back()}
          />
        </View>
      </Screen>
    </>
  );
}

function CategorySection({
  title,
  entries,
  chosen,
  onPick,
  theme,
}: {
  title: string;
  entries: Entry[];
  chosen: MascotKey | null;
  onPick: (k: MascotKey) => void;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={{ marginTop: SPACING.md }}>
      <Text
        style={{
          ...FONT.bold,
          color: theme.colors.sage,
          textTransform: "uppercase",
          letterSpacing: 1.5,
          fontSize: 11,
          marginBottom: SPACING.md,
        }}
      >
        {title}
      </Text>
      <View style={styles.grid}>
        {entries.map((entry) => {
          const isChosen = chosen === entry.key;
          return (
            <Pressable
              key={entry.key}
              onPress={() => onPick(entry.key)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: isChosen ? theme.colors.accent : theme.colors.border,
                  borderWidth: isChosen ? 2.5 : 1.5,
                  transform: [{ scale: pressed ? 0.97 : 1 }],
                },
              ]}
            >
              <View style={styles.imageWrap}>
                <Image source={entry.source} style={styles.image} resizeMode="cover" />
                {isChosen && (
                  <View style={[styles.selectedBadge, { backgroundColor: theme.colors.accent }]}>
                    <IconSymbol name="checkmark" size={16} color="#FFFFFF" />
                  </View>
                )}
              </View>
              <Text
                align="center"
                style={[styles.label, { ...FONT.bold, color: theme.colors.text }]}
              >
                {entry.labelEn}
              </Text>
              <Text
                align="center"
                style={{
                  fontSize: 11,
                  color: theme.colors.sage,
                  textTransform: "uppercase",
                  letterSpacing: 0.8,
                }}
              >
                {entry.labelTr}
              </Text>
              <Text
                align="center"
                style={[
                  styles.vibe,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {entry.vibeEn}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.sm,
    justifyContent: "space-between",
  },
  card: {
    width: "48%",
    padding: SPACING.sm,
    borderRadius: RADIUS.xl,
    alignItems: "center",
    marginBottom: SPACING.sm,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.05,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 2 },
    }),
  },
  imageWrap: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: RADIUS.lg,
    overflow: "hidden",
    marginBottom: SPACING.xs,
    position: "relative",
  },
  image: { width: "100%", height: "100%" },
  selectedBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 14,
    marginTop: 2,
  },
  vibe: {
    fontSize: 11,
    marginTop: 2,
    fontStyle: "italic",
  },
});
