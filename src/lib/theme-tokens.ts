import type { Theme } from "./theme";

/** Theme token values. src/app/globals.css mirrors these (a test checks every value is there). */
export const TOKENS: Record<Theme, Record<string, string>> = {
  light: {
    text: "#1b2340",
    muted: "#4a5268",
    "tim-text": "#5b3fa0",
    vao: "#1f6a47",
    "ra-warn": "#9a3a24",
    no: "#1a6482",
    card: "#ffffff",
    line: "#e1e5ec",
    "sky-top": "#a9d6f0",
    "on-ra-warn": "#ffffff",
    "on-ink": "#ffffff",
    glass: "rgba(255,255,255,.55)",
    "glass-list-bg": "rgba(255,255,255,.85)",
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
    "on-ra-warn": "#1b2340",
    "on-ink": "#0b1230",
    glass: "rgba(20,30,60,.45)",
    "glass-list-bg": "rgba(20,30,60,.78)",
    "glass-strong": "rgba(20,30,60,.62)",
    "glass-edge": "rgba(255,255,255,.16)",
  },
};
