import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader, SiteFooter } from "@/components/site-shell";
import { openGraph, siteUrl } from "@/lib/site";

export const viewport: Viewport = { themeColor: "#faf6ef" };

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: "WearShop", template: "%s — WearShop" },
  description: "Одежда, обувь и аксессуары для всей семьи в Бишкеке.",
  applicationName: "WearShop",
  openGraph,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
