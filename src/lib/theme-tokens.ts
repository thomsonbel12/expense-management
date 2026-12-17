import type { Theme } from "./theme";

/**
 * Ledger tokens (docs/design/DESIGN.md). src/app/globals.css mirrors these exactly (contrast.test.ts
 * checks every value is there), and contrast.test.ts proves every text/background pair the UI uses.
 * Dark is the identity; light is the same page printed on newsprint.
 */
export const TOKENS: Record<Theme, Record<string, string>> = {
  light: {
    paper: "#f1f1ef",
    raised: "#f8f8f6",
    ink: "#121211",
    muted: "#5c5a55",
    rule: "#d5d3cd",
    "rule-strong": "#7d7a73",
    accent: "#c2380f",
    "on-accent": "#ffffff",
    "accent-text": "#b3330c",
    "accent-wash": "#f2e1d9",
  },
  dark: {
    paper: "#0c0c0b",
    raised: "#161615",
    ink: "#ece8df",
    muted: "#9c988e",
    rule: "#2b2a27",
    "rule-strong": "#6a675f",
    accent: "#ff5b2e",
    "on-accent": "#0c0c0b",
    "accent-text": "#ff7a55",
    "accent-wash": "#2a1611",
  },
};
