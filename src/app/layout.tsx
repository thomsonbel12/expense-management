import type { Metadata, Viewport } from "next";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";
import ThemeSync from "@/components/ThemeSync";
import ThemeScript from "@/components/ThemeScript";
import { TOKENS } from "@/lib/theme-tokens";
import { fontVars } from "./fonts";

// the status bar takes the paper color of each theme
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: TOKENS.light.paper },
    { media: "(prefers-color-scheme: dark)", color: TOKENS.dark.paper },
  ],
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Ví Hiểu Ý",
  description: "Sổ thu chi cá nhân",
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={fontVars} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        {children}
        <RegisterSW />
        <ThemeSync />
      </body>
    </html>
  );
}
