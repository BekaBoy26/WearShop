import type { Product } from "@/db/products";

export type CatalogFilters = { category: string; gender: string; search?: string; label?: string };

export function filterCatalog(products: Product[], { category, gender, search = "", label = "" }: CatalogFilters) {
  const query = search.trim().toLocaleLowerCase("ru-RU");
  return products.filter((product) => {
    const discounted = product.oldPrice !== null && product.oldPrice > product.price;
    return (!category || product.category === category)
      && (!gender || product.gender === gender)
      && (!query || product.title.toLocaleLowerCase("ru-RU").includes(query))
      && (!label || (label === "new" && product.isNew) || (label === "sale" && discounted));
  });
}
