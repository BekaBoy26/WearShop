import assert from "node:assert/strict";
import { getProducts } from "../src/db/products";
import { filterCatalog } from "../src/lib/catalog-filter";

delete process.env.DATABASE_URL;
const products = await getProducts();
assert.equal(filterCatalog(products, { category: "", gender: "" }).length, 6);
assert.equal(filterCatalog(products, { category: "shoes", gender: "" }).length, 2);
assert.equal(filterCatalog(products, { category: "shoes", gender: "kids" })[0]?.slug, "kids-sneakers");
assert.equal(filterCatalog(products, { category: "accessories", gender: "men" }).length, 0);
assert.equal(filterCatalog(products, { category: "shoes", gender: "kids", search: "  КРОССОВКИ ", label: "sale" }).length, 1);
assert.equal(filterCatalog(products, { category: "shoes", gender: "kids", label: "new" }).length, 0);
assert.equal(filterCatalog(products, { category: "", gender: "", label: "new" }).length, 3);
console.log("Фильтры каталога проверены");
