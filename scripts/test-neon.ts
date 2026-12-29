import "./load-env";
import assert from "node:assert/strict";
import { getDb } from "../src/db";
import { readProducts } from "../src/db/products";
import { getStoreSettings } from "../src/db/settings";

assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
const products = await readProducts(getDb());
const settings = await getStoreSettings();
assert.ok(products.length > 0, "Expected catalog products");
assert.ok(products.some((product) => product.images.length > 0), "Expected product images");
assert.ok(settings, "Expected store settings");
console.log(`Neon: ${products.length} visible products, ${products.reduce((count, product) => count + product.images.length, 0)} images, store settings found`);
