import type { Metadata } from "next";
import { getProducts } from "@/db/products";
import { CatalogBrowser } from "@/components/catalog-browser";

export const metadata: Metadata = {
  title: "Каталог — WearShop",
  description: "Одежда, обувь и аксессуары для всей семьи в Бишкеке.",
};

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const products = await getProducts();
  return (
    <main>
      <div className="catalog-heading">
        <h1>Каталог</h1>
        <p>Одежда, обувь и аксессуары для всей семьи.</p>
      </div>
      <CatalogBrowser products={products} />
    </main>
  );
}
