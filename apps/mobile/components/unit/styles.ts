import { StyleSheet } from "react-native";

import { SPACING } from "@/theme";

// Layout pieces shared by the unit player screen and its phase views.
export const sharedStyles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl },
  stickyCta: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 0,
  },
});
