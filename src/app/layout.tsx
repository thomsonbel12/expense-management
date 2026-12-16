import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";
import LiquidGlass from "@/components/LiquidGlass";
import ThemeSync from "@/components/ThemeSync";
import ThemeScript from "@/components/ThemeScript";
import { TOKENS } from "@/lib/theme-tokens";

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-be-vietnam-pro",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

// theme color matches the scene sky so the status bar blends in, per light/dark
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: TOKENS.light["sky-top"] },
    { media: "(prefers-color-scheme: dark)", color: TOKENS.dark["sky-top"] },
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
    <html lang="vi" className={beVietnamPro.variable} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="font-sans antialiased">
        <LiquidGlass />
        {children}
        <RegisterSW />
        <ThemeSync />
      </body>
    </html>
  );
}
