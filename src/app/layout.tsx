import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-be-vietnam-pro",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

// theme color matches the app background (giay) so the status bar blends in
export const viewport: Viewport = { themeColor: "#F4F6F8", viewportFit: "cover" };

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
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="font-sans antialiased">
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
