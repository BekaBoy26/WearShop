import { strict as assert } from "node:assert";
import { PGlite } from "@electric-sql/pglite";
import { del, put } from "@vercel/blob";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/db/schema";
import { addProductImage, createProduct, deleteProductImage, readProductById, readProductImages, setCoverImage } from "../src/db/products-admin";
import { isStoredPhoto, jpegSize } from "../src/lib/photo";
import { emptyProductDraft, validateProduct } from "../src/lib/product-input";
import { startLocalBlob } from "./local-blob";
import { tinyJpeg } from "./tiny-jpeg";

assert.deepEqual(jpegSize(tinyJpeg), { width: 4, height: 3 });
const frame = tinyJpeg.indexOf(Buffer.from([0xff, 0xc0]));
const noWidth = Buffer.from(tinyJpeg);
noWidth.writeUInt16BE(0, frame + 7);
const longSegment = Buffer.from(tinyJpeg);
longSegment.writeUInt16BE(0xffff, 4);
const broken: Record<string, Uint8Array> = {
  "пусто": new Uint8Array(),
  "обрезан": tinyJpeg.subarray(0, -2),
  "PNG": Buffer.from("89504e470d0a1a0a0000000d49484452ffd9", "hex"),
  "только маркеры": Buffer.from("ffd8ffd9", "hex"),
  "мусор внутри": Buffer.concat([tinyJpeg.subarray(0, 2), Buffer.from("<svg></svg>"), tinyJpeg.subarray(-2)]),
  "без начала": tinyJpeg.subarray(1),
  "без сжатых данных": Buffer.concat([tinyJpeg.subarray(0, tinyJpeg.indexOf(Buffer.from([0xff, 0xda]))), tinyJpeg.subarray(-2)]),
  "нулевая ширина": noWidth,
  "сегмент длиннее файла": longSegment,
};
for (const [name, bytes] of Object.entries(broken)) assert.equal(jpegSize(bytes), null, name);

assert.ok(isStoredPhoto("https://abc.public.blob.vercel-storage.com/products/1/a.jpg"));
for (const url of [
  "/products/bag.svg", "http://abc.public.blob.vercel-storage.com/a.jpg", "https://public.blob.vercel-storage.com.example.com/a.jpg",
  "https://example.com/a.jpg?x=.public.blob.vercel-storage.com", "https://abc.private.blob.vercel-storage.com/a.jpg",
]) assert.equal(isStoredPhoto(url), false, url);

const client = new PGlite();
try {
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  const draft = validateProduct({ ...emptyProductDraft, title: "Фото", description: "Проверка", price: "100" });
  assert.ok("values" in draft);
  const product = await createProduct(db, draft.values);
  const other = await createProduct(db, draft.values);
  await addProductImage(db, other.id, "/other.svg");
  const urls = async (id: number) => (await readProductImages(db, id)).map((image) => image.url);

  for (const url of ["/a", "/b", "/c"]) await addProductImage(db, product.id, url);
  assert.deepEqual(await urls(product.id), ["/a", "/b", "/c"]);
  const [a, b, c] = await readProductImages(db, product.id);
  assert.equal(await setCoverImage(db, c.id), true);
  assert.deepEqual(await urls(product.id), ["/c", "/a", "/b"]);
  assert.equal(await setCoverImage(db, c.id), true);
  assert.equal(await setCoverImage(db, b.id), true);
  assert.deepEqual(await urls(product.id), ["/b", "/c", "/a"]);
  // Витрина видит тот же порядок.
  assert.deepEqual((await readProductById(db, product.id))!.images, ["/b", "/c", "/a"]);
  assert.deepEqual(await urls(other.id), ["/other.svg"]);

  assert.equal(await deleteProductImage(db, b.id), "/b");
  assert.equal(await deleteProductImage(db, b.id), null);
  assert.equal(await setCoverImage(db, b.id), false);
  await addProductImage(db, product.id, "/d");
  assert.deepEqual(await urls(product.id), ["/c", "/a", "/d"]);
  assert.equal(await deleteProductImage(db, a.id), "/a");

  // Одинаковые позиции, как у демо-товаров, не мешают выбрать обложку.
  await db.insert(schema.productImages).values([{ productId: other.id, url: "/tie.svg" }]);
  assert.equal(await setCoverImage(db, (await readProductImages(db, other.id))[1].id), true);
  assert.deepEqual(await urls(other.id), ["/tie.svg", "/other.svg"]);
} finally {
  await client.close();
}

// Подделка говорит на том же языке, что настоящий SDK.
const blob = await startLocalBlob();
try {
  Object.assign(process.env, { VERCEL_BLOB_API_URL: blob.endpoint, BLOB_READ_WRITE_TOKEN: blob.token, BLOB_STORE_ID: "", VERCEL_OIDC_TOKEN: "" });
  const saved = await put("products/1/a.jpg", tinyJpeg, { access: "public", contentType: "image/jpeg" });
  assert.equal(saved.url, "https://e2estore.public.blob.vercel-storage.com/products/1/a.jpg");
  assert.ok(isStoredPhoto(saved.url));
  assert.deepEqual(blob.files.get(saved.url), tinyJpeg);
  await del([saved.url]);
  assert.equal(blob.files.size, 0);
  blob.setMode("forbidden");
  await assert.rejects(put("products/1/b.jpg", tinyJpeg, { access: "public" }), /Access denied/);
  blob.setMode("unavailable");
  await assert.rejects(put("products/1/b.jpg", tinyJpeg, { access: "public", abortSignal: AbortSignal.timeout(2000) }), { name: "TimeoutError" });
} finally {
  await blob.close();
}
console.log("Фото товаров проверены");
