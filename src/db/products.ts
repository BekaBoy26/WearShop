import { and, asc, desc, eq, type SQL } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { getDb } from "./index";
import { demoProducts } from "./seed";

export type ProductDb = NeonHttpDatabase<typeof schema> | PgliteDatabase<typeof schema>;
export type Product = typeof schema.products.$inferSelect & { images: string[] };

// Общая выборка товаров с фото. Что показывать, решает вызывающий через условие.
export async function selectProducts(db: ProductDb, where?: SQL): Promise<Product[]> {
  const rows = await db.select({ product: schema.products, image: schema.productImages.url })
    .from(schema.products)
    .leftJoin(schema.productImages, eq(schema.products.id, schema.productImages.productId))
    .where(where)
    .orderBy(desc(schema.products.createdAt), asc(schema.products.id), asc(schema.productImages.position), asc(schema.productImages.id));
  const products = new Map<number, Product>();
  for (const { product, image } of rows) {
    if (!products.has(product.id)) products.set(product.id, { ...product, images: [] });
    if (image) products.get(product.id)!.images.push(image);
  }
  return [...products.values()];
}

// Витрина: скрытые товары сюда не попадают.
export async function readProducts(db: ProductDb, slug?: string): Promise<Product[]> {
  return selectProducts(db, and(eq(schema.products.isHidden, false), slug ? eq(schema.products.slug, slug) : undefined));
}

export async function getProducts(): Promise<Product[]> {
  if (!process.env.DATABASE_URL) {
    return demoProducts.map(({ image, ...product }, index) => ({
      id: index + 1, oldPrice: null, isNew: false, isHidden: false,
      createdAt: new Date("2026-01-01T00:00:00Z"), ...product, sizes: product.sizes ?? [], images: [image],
    }));
  }
  return readProducts(getDb());
}

export async function getProduct(slug: string): Promise<Product | null> {
  if (!slug) return null;
  if (!process.env.DATABASE_URL) {
    return (await getProducts()).find((product) => product.slug === slug) ?? null;
  }
  return (await readProducts(getDb(), slug))[0] ?? null;
}
