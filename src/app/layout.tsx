import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader, SiteFooter } from "@/components/site-shell";

export const metadata: Metadata = {
  title: { default: "WearShop", template: "%s — WearShop" },
  description: "Одежда, обувь и аксессуары для всей семьи в Бишкеке.",
  applicationName: "WearShop",
  openGraph: {
    siteName: "WearShop",
    locale: "ru_KG",
    type: "website",
  },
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
