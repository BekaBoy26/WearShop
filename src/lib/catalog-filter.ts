import type { Product } from "@/db/products";

export type CatalogFilters = { category: string; gender: string; search?: string; label?: string; size?: string };
export type CatalogSort = "default" | "priceAsc" | "priceDesc" | "name";

export function sortCatalog(products: Product[], sort: CatalogSort) {
  const result = [...products];
  if (sort === "priceAsc") result.sort((a, b) => a.price - b.price);
  if (sort === "priceDesc") result.sort((a, b) => b.price - a.price);
  if (sort === "name") result.sort((a, b) => a.title.localeCompare(b.title, "ru"));
  return result;
}

export function filterCatalog(products: Product[], { category, gender, search = "", label = "", size = "" }: CatalogFilters) {
  const query = search.trim().toLocaleLowerCase("ru-RU");
  return products.filter((product) => {
    const discounted = product.oldPrice !== null && product.oldPrice > product.price;
    return (!category || product.category === category)
      && (!gender || product.gender === gender)
      && (!size || product.sizes.includes(size))
      && (!query || product.title.toLocaleLowerCase("ru-RU").includes(query))
      && (!label || (label === "new" && product.isNew) || (label === "sale" && discounted));
  });
}
