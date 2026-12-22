import { View, StyleSheet, ScrollView, Pressable } from "react-native";

import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { BilingualHero } from "@/components/ui/bilingual-hero";
import { CustomEmoji } from "@/components/ui/custom-emoji";
import { SPACING, RADIUS, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";
import type {
  RenderedBody,
  ConceptBlock,
  CalloutBlock,
  PullQuoteBlock,
  PairBlock,
} from "./types";
import { normalizeSection, bilingual, iconForSection } from "./helpers";
import { RichText } from "./rich-text";
import { ExampleCard } from "./example-card";
import { MetaChip } from "./meta-chip";
import { sharedStyles } from "./styles";

export function ConceptView({
  titleI18n,
  rendered,
  xpReward,
  durationMin,
  sourceLang,
  targetLang,
  onDone,
  onBack,
  theme,
  t,
}: {
  titleI18n: Record<string, string>;
  rendered: RenderedBody;
  xpReward: number;
  durationMin: number;
  sourceLang: string;
  targetLang: string;
  onDone: () => void;
  onBack: () => void;
  theme: ReturnType<typeof useTheme>;
  t: any;
}) {
  // Bilingual title: native (small green above) + target (big salmon serif below).
  const heroTitle = bilingual(titleI18n, undefined, sourceLang, targetLang);
  const takeaway = bilingual(
    rendered.key_takeaway_i18n,
    rendered.key_takeaway,
    sourceLang,
    targetLang
  );
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120, paddingHorizontal: 0 }}
      >
        {/* HERO — chips + centered bilingual title + optional emoji + intro */}
        <View style={styles.hero}>
          <View style={[styles.chipRow, { justifyContent: "center" }]}>
            <MetaChip
              icon="clock.fill"
              text={t("unitPlayer.durationMin", { min: durationMin })}
              theme={theme}
            />
            <MetaChip
              icon="sparkles"
              text={`${xpReward} XP`}
              theme={theme}
              variant="accent"
            />
          </View>

          <BilingualHero
            targetTitle={heroTitle.target}
            nativeTitle={heroTitle.native ?? ""}
            subtitle={rendered.intro}
            emoji={rendered.hero_emoji}
            marginTop={SPACING.lg}
          />

          {takeaway.target && (
            <View
              style={[
                styles.keyTakeaway,
                {
                  backgroundColor: theme.colors.accentSoft,
                  borderLeftColor: theme.colors.accent,
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <CustomEmoji code="💡" size={18} />
                <Text
                  variant="caption"
                  style={{
                    color: theme.colors.accent,
                    textTransform: "uppercase",
                    letterSpacing: 1.2,
                    fontSize: 11,
                    ...FONT.bold,
                  }}
                >
                  {t("unitPlayer.keyTakeaway")}
                </Text>
              </View>
              {/* Target-language takeaway — prominent, serif italic */}
              <Text
                variant="body"
                style={{
                  marginTop: SPACING.xs,
                  ...FONT.serifMedium,
                  fontStyle: "italic",
                  fontSize: 18,
                  lineHeight: 24,
                  color: theme.colors.text,
                }}
              >
                {takeaway.target}
              </Text>
              {takeaway.native && (
                <Text
                  variant="caption"
                  style={{
                    marginTop: 6,
                    fontSize: 13,
                    lineHeight: 18,
                    color: theme.colors.textSecondary,
                    ...FONT.medium,
                  }}
                >
                  {takeaway.native}
                </Text>
              )}
            </View>
          )}
        </View>

        {/* SECTIONS */}
        {rendered.sections.map((rawSection, i) => {
          const s = normalizeSection(rawSection);
          const sectionNum = String(i + 1).padStart(2, "0");
          return (
            <View key={i} style={styles.sectionBlock}>
              {/* Numbered divider */}
              <View style={styles.numberedDivider}>
                <View
                  style={[
                    styles.dividerLine,
                    { backgroundColor: theme.colors.border },
                  ]}
                />
                <View
                  style={[
                    styles.dividerChip,
                    { backgroundColor: theme.colors.background, borderColor: theme.colors.border },
                  ]}
                >
                  <Text
                    variant="caption"
                    style={{
                      ...FONT.bold,
                      color: theme.colors.textSecondary,
                      letterSpacing: 2,
                      fontSize: 11,
                    }}
                  >
                    {sectionNum}
                  </Text>
                </View>
                <View
                  style={[
                    styles.dividerLine,
                    { backgroundColor: theme.colors.border },
                  ]}
                />
              </View>

              {/* Bilingual section header — target big coral, native small sage */}
              {(() => {
                const sh = bilingual(s.heading_i18n, s.heading, sourceLang, targetLang);
                return (
                  <View style={styles.sectionHeader}>
                    <View
                      style={[
                        styles.sectionIconWrap,
                        { backgroundColor: theme.colors.accentSoft },
                      ]}
                    >
                      {s.icon && !/^[a-z.]+$/.test(s.icon) ? (
                        <Text style={{ fontSize: 20 }}>{s.icon}</Text>
                      ) : (
                        <IconSymbol
                          name={((s.icon as any) || iconForSection(sh.target)) as any}
                          size={18}
                          color={theme.colors.accent}
                        />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        variant="heading"
                        style={{
                          ...FONT.bold,
                          letterSpacing: 0.2,
                          textTransform: "uppercase",
                          fontSize: 16,
                          color: theme.colors.accent,
                          lineHeight: 20,
                        }}
                      >
                        {sh.target}
                      </Text>
                      {sh.native && (
                        <Text
                          variant="caption"
                          style={{
                            marginTop: 2,
                            ...FONT.medium,
                            color: theme.colors.sage,
                            fontSize: 12,
                            letterSpacing: 0.6,
                            textTransform: "uppercase",
                          }}
                        >
                          {sh.native}
                        </Text>
                      )}
                    </View>
                  </View>
                );
              })()}

              {/* Blocks */}
              <View style={{ gap: SPACING.md, marginTop: SPACING.md }}>
                {s.blocks.map((b, bi) => (
                  <BlockRenderer key={bi} block={b} theme={theme} />
                ))}
              </View>
            </View>
          );
        })}

        {/* EXAMPLES — quote style */}
        <View style={styles.examplesBlock}>
          <View style={styles.numberedDivider}>
            <View
              style={[styles.dividerLine, { backgroundColor: theme.colors.border }]}
            />
            <View
              style={[
                styles.dividerChip,
                { backgroundColor: theme.colors.background, borderColor: theme.colors.border },
              ]}
            >
              <CustomEmoji code="✨" size={18} />
            </View>
            <View
              style={[styles.dividerLine, { backgroundColor: theme.colors.border }]}
            />
          </View>

          <View style={styles.sectionHeader}>
            <View
              style={[
                styles.sectionIconWrap,
                { backgroundColor: theme.colors.accentSoft },
              ]}
            >
              <IconSymbol
                name="quote.bubble.fill"
                size={18}
                color={theme.colors.accent}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                variant="heading"
                style={{
                  ...FONT.bold,
                  letterSpacing: 0.2,
                  textTransform: "uppercase",
                  fontSize: 16,
                  color: theme.colors.accent,
                  lineHeight: 20,
                }}
              >
                EXAMPLES
              </Text>
              <Text
                variant="caption"
                style={{
                  marginTop: 2,
                  ...FONT.medium,
                  color: theme.colors.sage,
                  fontSize: 12,
                  letterSpacing: 0.6,
                  textTransform: "uppercase",
                }}
              >
                ÖRNEKLER
              </Text>
            </View>
          </View>

          <View style={{ gap: SPACING.md, marginTop: SPACING.md }}>
            {rendered.examples.map((e, i) => (
              <ExampleCard key={i} example={e} theme={theme} sourceLang={sourceLang} />
            ))}
          </View>
        </View>

        {/* Bottom padding for sticky CTA */}
        <View style={{ height: SPACING.xl }} />
      </ScrollView>

      {/* Sticky bottom CTA */}
      <View style={[sharedStyles.stickyCta, { backgroundColor: theme.colors.background }]}>
        <Button label={t("unitPlayer.startQuiz")} onPress={onDone} />
        <Pressable onPress={onBack} style={styles.backLink}>
          <IconSymbol name="chevron.left" size={14} color={theme.colors.textSecondary} />
          <Text variant="caption" color="textSecondary">
            {t("common.back")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// ---------------- BlockRenderer + block components ----------------

function BlockRenderer({
  block,
  theme,
}: {
  block: ConceptBlock;
  theme: ReturnType<typeof useTheme>;
}) {
  switch (block.type) {
    case "paragraph":
      return <RichText source={block.body} theme={theme} />;
    case "callout":
      return <CalloutView block={block} theme={theme} />;
    case "pull_quote":
      return <PullQuoteView block={block} theme={theme} />;
    case "pair":
      return <PairView block={block} theme={theme} />;
    default:
      return null;
  }
}

// Callout block — flavored coloring for tip/warning/insight/note
function CalloutView({
  block,
  theme,
}: {
  block: CalloutBlock;
  theme: ReturnType<typeof useTheme>;
}) {
  const palette = {
    tip: { bg: theme.colors.skySoft, fg: theme.colors.sky, icon: "💡" },
    insight: { bg: theme.colors.accentSoft, fg: theme.colors.accent, icon: "✨" },
    warning: {
      bg: "rgba(232,155,43,0.15)",
      fg: theme.colors.warning,
      icon: "⚠️",
    },
    note: { bg: theme.colors.surface, fg: theme.colors.textSecondary, icon: "📝" },
  }[block.flavor];

  return (
    <View
      style={[
        styles.calloutCard,
        { backgroundColor: palette.bg, borderLeftColor: palette.fg },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING.xs }}>
        <CustomEmoji code={palette.icon} size={18} />
        {block.title && (
          <Text
            variant="caption"
            style={{
              ...FONT.bold,
              color: palette.fg,
              textTransform: "uppercase",
              letterSpacing: 1,
              fontSize: 11,
            }}
          >
            {block.title}
          </Text>
        )}
      </View>
      <View style={{ marginTop: block.title || palette.icon ? 6 : 0 }}>
        <RichText source={block.body} theme={theme} />
      </View>
    </View>
  );
}

// Pull quote — big serif italic with coral quote marks
function PullQuoteView({
  block,
  theme,
}: {
  block: PullQuoteBlock;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={styles.pullQuote}>
      <Text
        style={{
          fontSize: 60,
          lineHeight: 60,
          color: theme.colors.accent,
          ...FONT.serifHeavy,
          height: 40,
        }}
      >
        ‟
      </Text>
      <Text
        variant="title"
        style={{
          ...FONT.serif,
          fontStyle: "italic",
          fontSize: 22,
          lineHeight: 30,
          marginTop: -8,
          color: theme.colors.text,
        }}
      >
        {block.body}
      </Text>
      {block.attribution && (
        <Text
          variant="caption"
          color="textSecondary"
          style={{ marginTop: SPACING.xs, ...FONT.medium }}
        >
          — {block.attribution}
        </Text>
      )}
    </View>
  );
}

// Formal / Informal side-by-side pair
function PairView({
  block,
  theme,
}: {
  block: PairBlock;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={styles.pairRow}>
      <PairCard
        label={block.formal.label}
        icon={block.formal.icon ?? "🎩"}
        items={block.formal.items}
        bg={theme.colors.goldSoft}
        fg={theme.colors.gold}
      />
      <PairCard
        label={block.informal.label}
        icon={block.informal.icon ?? "👕"}
        items={block.informal.items}
        bg={theme.colors.sageSoft}
        fg={theme.colors.sage}
      />
    </View>
  );
}

function PairCard({
  label,
  icon,
  items,
  bg,
  fg,
}: {
  label: string;
  icon: string;
  items: string[];
  bg: string;
  fg: string;
}) {
  return (
    <View style={[styles.pairCard, { backgroundColor: bg, borderLeftColor: fg }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <CustomEmoji code={icon} size={16} />
        <Text
          variant="caption"
          style={{
            ...FONT.bold,
            color: fg,
            textTransform: "uppercase",
            letterSpacing: 1.2,
            fontSize: 11,
          }}
        >
          {label}
        </Text>
      </View>
      <View style={{ gap: 6, marginTop: SPACING.sm }}>
        {items.map((item, i) => (
          <Text key={i} variant="body" style={{ fontSize: 15, lineHeight: 20 }}>
            {item}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Hero
  hero: {
    marginBottom: SPACING.xl,
  },
  keyTakeaway: {
    marginTop: SPACING.lg,
    padding: SPACING.md,
    paddingLeft: SPACING.lg,
    borderRadius: RADIUS.md,
    borderLeftWidth: 4,
  },
  // Numbered magazine-style divider between sections
  numberedDivider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: SPACING.xl,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerChip: {
    marginHorizontal: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  // Callout card (tip/warning/insight/note)
  calloutCard: {
    padding: SPACING.md,
    paddingLeft: SPACING.lg,
    borderRadius: RADIUS.md,
    borderLeftWidth: 4,
  },
  // Formal/Informal pair
  pairRow: {
    flexDirection: "row",
    gap: SPACING.sm,
  },
  pairCard: {
    flex: 1,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderLeftWidth: 4,
    minHeight: 80,
  },
  // Pull quote — big serif italic
  pullQuote: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.md,
  },
  chipRow: { flexDirection: "row", gap: SPACING.xs },

  // Sections
  sectionBlock: {
    marginBottom: SPACING.xl,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  sectionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  // Examples
  examplesBlock: {
    marginTop: SPACING.md,
  },

  backLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginTop: SPACING.sm,
    padding: SPACING.xs,
  },
});
