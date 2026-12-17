import { IBM_Plex_Mono, Newsreader } from "next/font/google";

// Ledger type: Newsreader for words and display figures (optical sizes, Vietnamese marks), IBM Plex Mono
// for every other figure and label. Both carry the Vietnamese subset, so no third family is needed.
// Shared by the root layout and global-error, which renders its own <html>.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin", "vietnamese"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500"],
  display: "swap",
});

export const fontVars = `${newsreader.variable} ${plexMono.variable}`;
