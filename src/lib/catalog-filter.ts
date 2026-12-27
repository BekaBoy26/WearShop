import type { Product } from "@/db/products";

export function filterCatalog(products: Product[], category: string, gender: string) {
  return products.filter((product) => (!category || product.category === category) && (!gender || product.gender === gender));
}
