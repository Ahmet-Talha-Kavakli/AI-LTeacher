import { Fragment } from "react";
import { View, StyleSheet, Text as RNText } from "react-native";

import { SPACING, TEXT, FONT } from "@/theme";
import { useTheme } from "@/hooks/use-theme";

// Minimal inline markdown.
//
// Parses **bold**, *italic*, and "- bullet" list items. Zero external deps,
// pure RN Text — plays nicely with Apple-native rendering pipeline.

export function RichText({
  source,
  theme,
}: {
  source: string;
  theme: ReturnType<typeof useTheme>;
}) {
  const lines = source.split("\n");
  const blocks: Array<{ kind: "para" | "bullet"; text: string }> = [];
  let paraBuf: string[] = [];
  const flushPara = () => {
    if (paraBuf.length > 0) {
      blocks.push({ kind: "para", text: paraBuf.join(" ") });
      paraBuf = [];
    }
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^-\s+/.test(trimmed)) {
      flushPara();
      blocks.push({ kind: "bullet", text: trimmed.replace(/^-\s+/, "") });
    } else if (trimmed === "") {
      flushPara();
    } else {
      paraBuf.push(trimmed);
    }
  }
  flushPara();

  return (
    <View style={{ gap: SPACING.sm }}>
      {blocks.map((b, i) =>
        b.kind === "para" ? (
          <RNText key={i} style={[TEXT.body, { color: theme.colors.text }]}>
            {renderInline(b.text, theme)}
          </RNText>
        ) : (
          <View key={i} style={styles.bulletRow}>
            <View style={[styles.bulletDot, { backgroundColor: theme.colors.accent }]} />
            <RNText style={[TEXT.body, { color: theme.colors.text, flex: 1 }]}>
              {renderInline(b.text, theme)}
            </RNText>
          </View>
        )
      )}
    </View>
  );
}

// Split a paragraph into inline spans for **bold** and *italic*.
// Regex captures both syntaxes at once, preserves surrounding text.
function renderInline(text: string, theme: ReturnType<typeof useTheme>) {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  return tokens.map((tok, i) => {
    if (/^\*\*[^*]+\*\*$/.test(tok)) {
      return (
        <RNText
          key={i}
          style={{ ...FONT.bold, color: theme.colors.text }}
        >
          {tok.slice(2, -2)}
        </RNText>
      );
    }
    if (/^\*[^*]+\*$/.test(tok)) {
      return (
        <RNText
          key={i}
          style={{
            ...FONT.medium,
            fontStyle: "italic",
            color: theme.colors.accent,
          }}
        >
          {tok.slice(1, -1)}
        </RNText>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

const styles = StyleSheet.create({
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 10,
  },
});
