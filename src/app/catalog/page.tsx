import type { Metadata } from "next";
import { getProducts } from "@/db/products";
import { ProductCard } from "@/components/product-card";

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
      {products.length > 0 ? <>
        <p className="catalog-count">Товаров в каталоге: {products.length}</p>
        <div className="product-grid">
          {products.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      </> : <p>В каталоге пока нет товаров.</p>}
    </main>
  );
}
