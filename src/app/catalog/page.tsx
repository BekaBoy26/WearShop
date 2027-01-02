import type { Metadata } from "next";
import { getProducts } from "@/db/products";
import { CatalogBrowser } from "@/components/catalog-browser";
import { Text } from "@/components/language";

export const metadata: Metadata = {
  title: "Каталог",
  description: "Все товары WearShop: поиск по названию, фильтры по категории, полу и размеру, цены в сомах.",
  alternates: { canonical: "/catalog" },
};

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const products = await getProducts();
  return (
    <main id="main-content">
      <div className="catalog-heading">
        <h1><Text id="catalog" /></h1>
        <p><Text id="catalogIntro" /></p>
      </div>
      <CatalogBrowser products={products} />
    </main>
  );
}
