import type { Theme } from "./theme";

/** Theme token values. src/app/globals.css mirrors these (a test checks every value is there). */
export const TOKENS: Record<Theme, Record<string, string>> = {
  light: {
    text: "#1b2340",
    muted: "#363e55",
    "tim-text": "#451f85",
    vao: "#10482c",
    "ra-warn": "#6c2310",
    no: "#0d3f57",
    card: "#ffffff",
    line: "#e1e5ec",
    "sky-top": "#a9d6f0",
    glass: "rgba(255,255,255,.55)",
    "glass-strong": "rgba(255,255,255,.72)",
    "glass-edge": "rgba(255,255,255,.8)",
  },
  dark: {
    text: "#eef0ff",
    muted: "#a9b1cc",
    "tim-text": "#b9a6ff",
    vao: "#7fd6a4",
    "ra-warn": "#ff9a7a",
    no: "#7cc4e0",
    card: "#141c3a",
    line: "#2b3558",
    "sky-top": "#070b22",
    glass: "rgba(20,30,60,.45)",
    "glass-strong": "rgba(20,30,60,.62)",
    "glass-edge": "rgba(255,255,255,.16)",
  },
};
