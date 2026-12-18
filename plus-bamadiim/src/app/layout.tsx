import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";
import { DemoBanner } from "@/components/demo-banner";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: "פלוס במדים — מתגייסים עם חלומות. משתחררים עם פלוס.", template: "%s | פלוס במדים" },
  description: "ליווי כלכלי אישי, ניהול תקציב וחיסכון ופיתוח מיומנויות דיגיטליות לחיילים בשירות.",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  openGraph: { locale: "he_IL", type: "website", siteName: "פלוס במדים" },
  appleWebApp: { capable: true, title: "פלוס במדים", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F5F7F4" }, { media: "(prefers-color-scheme: dark)", color: "#111713" }],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:right-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">דילוג לתוכן הראשי</a>
        <Providers>
          <DemoBanner />
          {children}
        </Providers>
      </body>
    </html>
  );
}
