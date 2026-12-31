import type { Metadata } from "next";
import { getProducts } from "@/db/products";
import { FavoritesList } from "@/components/favorites-list";
import { Text } from "@/components/language";

export const metadata: Metadata = { title: "Избранное", description: "Сохранённые товары WearShop." };
export const dynamic = "force-dynamic";

export default async function FavoritesPage() {
  const products = await getProducts();
  return <main id="main-content"><div className="catalog-heading"><h1><Text id="favorites" /></h1></div>
    <FavoritesList products={products} /></main>;
}
