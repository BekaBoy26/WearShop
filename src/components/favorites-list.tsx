"use client";

import Link from "next/link";
import type { Product } from "@/db/products";
import { useFavorites } from "./favorites";
import { useLanguage } from "./language";
import { ProductCard } from "./product-card";

export function FavoritesList({ products }: { products: Product[] }) {
  const { slugs } = useFavorites();
  const { t } = useLanguage();
  const selected = products.filter((product) => slugs.includes(product.slug));
  return selected.length ? <div className="product-grid">{selected.map((product) => <ProductCard key={product.id} product={product} />)}</div>
    : <div className="catalog-empty"><p>{t.noFavorites}</p><Link href="/catalog">{t.browse}</Link></div>;
}
