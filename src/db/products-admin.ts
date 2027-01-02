// Чтение и запись товаров для админки. Права проверяет вызывающий код.
// neon-http не даёт интерактивных транзакций, поэтому здесь только одиночные запросы.
import { asc, eq, like, or, sql } from "drizzle-orm";
import * as schema from "./schema";
import { selectProducts, type ProductDb } from "./products";
import { slugify, type ProductValues } from "../lib/product-input";

const { products, productImages } = schema;

// Все товары, включая скрытые.
export async function readAllProducts(db: ProductDb) {
  return selectProducts(db);
}

export async function readProductById(db: ProductDb, id: number) {
  return (await selectProducts(db, eq(products.id, id)))[0] ?? null;
}

async function freeSlug(db: ProductDb, base: string) {
  const rows = await db.select({ slug: products.slug }).from(products)
    .where(or(eq(products.slug, base), like(products.slug, `${base}-%`)));
  const taken = new Set(rows.map((row) => row.slug));
  let slug = base;
  for (let number = 2; taken.has(slug); number++) slug = `${base}-${number}`;
  return slug;
}

export async function createProduct(db: ProductDb, values: ProductValues) {
  const base = slugify(values.title);
  // Если адрес успели занять между выборкой и вставкой, подбираем следующий.
  for (let attempt = 0; attempt < 10; attempt++) {
    const [created] = await db.insert(products).values({ ...values, slug: await freeSlug(db, base) })
      .onConflictDoNothing({ target: products.slug }).returning();
    if (created) return created;
  }
  throw new Error("Не удалось подобрать свободный адрес товара");
}

// slug не меняется: на него ведут ссылки и избранное.
export async function updateProduct(db: ProductDb, id: number, values: ProductValues) {
  return (await db.update(products).set(values).where(eq(products.id, id)).returning()).length > 0;
}

export async function setProductHidden(db: ProductDb, id: number, isHidden: boolean) {
  return (await db.update(products).set({ isHidden }).where(eq(products.id, id)).returning()).length > 0;
}

// Записи о фото удаляются каскадом.
export async function deleteProduct(db: ProductDb, id: number) {
  return (await db.delete(products).where(eq(products.id, id)).returning()).length > 0;
}

// Порядок тот же, что на витрине: первое фото — обложка.
export async function readProductImages(db: ProductDb, productId: number) {
  return db.select({ id: productImages.id, url: productImages.url }).from(productImages)
    .where(eq(productImages.productId, productId)).orderBy(asc(productImages.position), asc(productImages.id));
}

// Новое фото встаёт в конец.
export async function addProductImage(db: ProductDb, productId: number, url: string) {
  const position = sql`(select coalesce(max(position), -1) + 1 from product_images where product_id = ${productId})`;
  await db.insert(productImages).values({ productId, url, position });
}

// Возвращает адрес удалённого фото или null, если записи уже нет.
export async function deleteProductImage(db: ProductDb, id: number) {
  return (await db.delete(productImages).where(eq(productImages.id, id)).returning())[0]?.url ?? null;
}

// Один запрос: выбранное фото встаёт перед всеми, порядок остальных не меняется.
export async function setCoverImage(db: ProductDb, id: number) {
  const position = sql`(select min(other.position) - 1 from product_images as other where other.product_id = ${productImages.productId})`;
  return (await db.update(productImages).set({ position }).where(eq(productImages.id, id)).returning()).length > 0;
}
