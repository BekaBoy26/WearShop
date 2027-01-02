import { strict as assert } from "node:assert";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/db/schema";
import { readProducts } from "../src/db/products";
import { createProduct, deleteProduct, readAllProducts, readProductById, setProductHidden, updateProduct } from "../src/db/products-admin";
import {
  emptyProductDraft, parseProductId, productLimits, readProductForm, slugify, validateProduct, type ProductDraft,
} from "../src/lib/product-input";
import { standardSizes } from "../src/lib/sizes";

const valid: ProductDraft = {
  ...emptyProductDraft, title: "  Тёплый   свитер ", description: " Описание\r\nв две строки ", price: "2500",
  sizes: [" M ", "L", "", "M", "  "],
};
const values = (draft: Partial<ProductDraft> = {}) => {
  const result = validateProduct({ ...valid, ...draft });
  assert.ok("values" in result, JSON.stringify(result));
  return result.values;
};
const errors = (draft: Partial<ProductDraft>) => {
  const result = validateProduct({ ...valid, ...draft });
  return "errors" in result ? result.errors : [];
};

assert.deepEqual(values(), {
  title: "Тёплый свитер", description: "Описание\nв две строки", price: 2500, oldPrice: null,
  category: "clothing", gender: "women", sizes: ["M", "L"], isNew: false, isHidden: false,
});
assert.equal(values({ price: "1" }).price, 1);
assert.equal(values({ price: String(productLimits.price) }).price, productLimits.price);
assert.equal(values({ oldPrice: " 2501 " }).oldPrice, 2501);
assert.equal(values({ oldPrice: "  " }).oldPrice, null);
assert.equal(values({ title: "я".repeat(productLimits.title) }).title.length, productLimits.title);
assert.deepEqual(values({ sizes: [] }).sizes, []);

for (const title of ["", "   ", "я".repeat(productLimits.title + 1)]) assert.deepEqual(errors({ title }), ["title"]);
for (const description of ["", " \n ", "я".repeat(productLimits.description + 1)]) assert.deepEqual(errors({ description }), ["description"]);
for (const price of ["", "0", "-5", "12.5", "1e3", "0x10", "abc", String(productLimits.price + 1)]) {
  assert.deepEqual(errors({ price }), ["price"], price);
}
for (const oldPrice of ["2500", "2499", "0", "abc", "3000.5", String(productLimits.price + 1)]) {
  assert.deepEqual(errors({ oldPrice }), ["oldPrice"], oldPrice);
}
assert.deepEqual(errors({ category: "toys" }), ["category"]);
assert.deepEqual(errors({ gender: "" }), ["gender"]);
assert.deepEqual(errors({ sizes: ["x".repeat(productLimits.sizeLength + 1)] }), ["sizes"]);
assert.deepEqual(errors({ sizes: Array.from({ length: productLimits.sizes + 1 }, (_, index) => String(index)) }), ["sizes"]);
assert.equal(values({ sizes: Array.from({ length: productLimits.sizes }, (_, index) => String(index)) }).sizes.length, productLimits.sizes);

const form = new FormData();
for (const [name, value] of [["title", "Кеды"], ["sizes", "36"], ["sizes", "37"], ["customSizes", "40, 41 ,"], ["isNew", "on"]]) form.append(name, value);
form.append("price", new Blob(["1"]));
assert.deepEqual(readProductForm(form), {
  title: "Кеды", description: "", price: "", oldPrice: "", category: "", gender: "",
  sizes: ["36", "37", "40", " 41 ", ""], isNew: true, isHidden: false,
});

assert.equal(parseProductId("12"), 12);
assert.equal(parseProductId(12), 12);
for (const id of ["", "0", "-1", "1.5", "1e2", " 1", "abc", "2147483648", 0, 1.5, Number.NaN, null, undefined, {}]) {
  assert.equal(parseProductId(id), null, String(id));
}

assert.equal(slugify("Тёплый свитер"), "tyoplyy-sviter");
assert.equal(slugify("Өрүк ң, Жаңы!"), "oruk-ng-zhangy");
assert.equal(slugify("Щётка объём 2 XL"), "schyotka-obyom-2-xl");
// «й» и «ё» из двух знаков дают тот же адрес.
assert.equal(slugify("Тёплый свитер".normalize("NFD")), "tyoplyy-sviter");
assert.equal(slugify("Crème brûlée"), "creme-brulee");
assert.equal(slugify("!!! ???"), "product");
assert.equal(slugify("а".repeat(100)).length, 60);
assert.equal(slugify(`${"a".repeat(59)} b`), "a".repeat(59));

assert.deepEqual(standardSizes("accessories", "women"), []);
assert.deepEqual([standardSizes("shoes", "kids")[0], standardSizes("shoes", "men")[0]], ["24", "35"]);
assert.ok(standardSizes("clothing", "kids").includes("110") && standardSizes("clothing", "men").includes("XL"));

const client = new PGlite();
try {
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });

  const first = await createProduct(db, values());
  assert.equal(first.slug, "tyoplyy-sviter");
  assert.equal((await createProduct(db, values())).slug, "tyoplyy-sviter-2");
  assert.equal((await createProduct(db, values())).slug, "tyoplyy-sviter-3");
  // Похожий адрес не мешает.
  assert.equal((await createProduct(db, values({ title: "Тёплый" }))).slug, "tyoplyy");

  // Одновременное создание: уникальный индекс не должен приводить к ошибке.
  const parallel = await Promise.all(Array.from({ length: 5 }, () => createProduct(db, values({ title: "Гонка" }))));
  assert.deepEqual(parallel.map((item) => item.slug).sort(), ["gonka", "gonka-2", "gonka-3", "gonka-4", "gonka-5"]);

  assert.equal(await updateProduct(db, first.id, values({ title: "Другое название", price: "900", oldPrice: "1000", isNew: true })), true);
  const updated = (await readProductById(db, first.id))!;
  assert.equal(updated.slug, first.slug);
  assert.deepEqual([updated.title, updated.price, updated.oldPrice, updated.isNew], ["Другое название", 900, 1000, true]);
  assert.equal(await updateProduct(db, first.id, values()), true);
  assert.equal((await readProductById(db, first.id))!.oldPrice, null);

  const total = (await readAllProducts(db)).length;
  assert.equal(await setProductHidden(db, first.id, true), true);
  assert.equal((await readProducts(db)).length, total - 1);
  assert.equal((await readProducts(db, first.slug)).length, 0);
  assert.equal((await readAllProducts(db)).length, total);
  assert.equal((await readProductById(db, first.id))!.isHidden, true);
  await setProductHidden(db, first.id, false);
  assert.equal((await readProducts(db, first.slug)).length, 1);

  await db.insert(schema.productImages).values({ productId: first.id, url: "/a.svg" });
  assert.equal(await deleteProduct(db, first.id), true);
  assert.equal(await readProductById(db, first.id), null);
  assert.equal((await db.select().from(schema.productImages)).length, 0);
  assert.equal((await readAllProducts(db)).length, total - 1);

  assert.equal(await updateProduct(db, first.id, values()), false);
  assert.equal(await setProductHidden(db, first.id, true), false);
  assert.equal(await deleteProduct(db, first.id), false);
  console.log("Управление товарами проверено");
} finally {
  await client.close();
}
