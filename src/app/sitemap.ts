import type { MetadataRoute } from "next";
import { getProducts } from "@/db/products";
import { logDatabaseError } from "@/lib/auth";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

// getProducts отдаёт только видимые товары. При сбое базы остаются постоянные страницы.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getProducts().catch((error) => { logDatabaseError(error); return []; });
  const paths = ["/", "/catalog", ...products.map((product) => `/catalog/${encodeURIComponent(product.slug)}`)];
  return paths.map((path) => ({ url: new URL(path, siteUrl()).href }));
}
