// Чтение и запись товаров для админки. Права проверяет вызывающий код.
// neon-http не даёт интерактивных транзакций, поэтому здесь только одиночные запросы.
import { eq, like, or } from "drizzle-orm";
import * as schema from "./schema";
import { selectProducts, type ProductDb } from "./products";
import { slugify, type ProductValues } from "../lib/product-input";

const { products } = schema;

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
