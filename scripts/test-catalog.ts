import assert from "node:assert/strict";
import { getProducts } from "../src/db/products";
import { filterCatalog } from "../src/lib/catalog-filter";

delete process.env.DATABASE_URL;
const products = await getProducts();
assert.equal(filterCatalog(products, "", "").length, 6);
assert.equal(filterCatalog(products, "shoes", "").length, 2);
assert.equal(filterCatalog(products, "shoes", "kids")[0]?.slug, "kids-sneakers");
assert.equal(filterCatalog(products, "accessories", "men").length, 0);
console.log("Фильтры каталога проверены");
