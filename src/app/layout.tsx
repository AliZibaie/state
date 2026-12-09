import type { Metadata, Viewport } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-vazirmatn",
  display: "swap",
});

export const metadata: Metadata = {
  title: "نبرد ایالت‌ها | State Conquest",
  description:
    "بازی استراتژیک تسخیر ایالت‌ها به سبک State.io با حالت دونفره آنلاین با رمز و نبرد با ربات هوشمند",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#060b16",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="font-sans antialiased bg-[#060b16] text-slate-100 selection:bg-sky-500/30 selection:text-sky-100 overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
