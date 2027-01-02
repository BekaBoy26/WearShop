import type { Metadata } from "next";

// Адрес сайта для ссылок в метаданных: на Vercel из его переменных, локально localhost.
export function siteUrl() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return new URL(host ? `https://${host}` : "http://localhost:3000");
}

// openGraph страницы заменяет общий целиком, поэтому общие поля лежат здесь.
export const openGraph = { siteName: "WearShop", locale: "ru_KG", type: "website" } satisfies Metadata["openGraph"];
