import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

type SeedDb = NeonHttpDatabase<typeof schema> | PgliteDatabase<typeof schema>;

export const demoProducts: (typeof schema.products.$inferInsert & { image: string })[] = [
  {
    slug: "linen-shirt", title: "Льняная рубашка", description: "Лёгкая рубашка свободного кроя для тёплых дней.",
    price: 2400, oldPrice: 2900, category: "clothing", gender: "men", sizes: ["M", "L", "XL"],
    isNew: true, image: "/products/shirt.svg",
  },
  {
    slug: "cotton-dress", title: "Хлопковое платье", description: "Повседневное платье из мягкого хлопка.",
    price: 3200, category: "clothing", gender: "women", sizes: ["S", "M", "L"],
    isNew: true, image: "/products/dress.svg",
  },
  {
    slug: "everyday-sneakers", title: "Кеды на каждый день", description: "Удобные кеды с гибкой подошвой.",
    price: 3600, oldPrice: 4200, category: "shoes", gender: "women", sizes: ["36", "37", "38", "39"],
    image: "/products/sneakers.svg",
  },
  {
    slug: "kids-hoodie", title: "Детское худи", description: "Мягкое худи с капюшоном и передним карманом.",
    price: 1800, category: "clothing", gender: "kids", sizes: ["110", "116", "122"],
    isNew: true, image: "/products/hoodie.svg",
  },
  {
    slug: "canvas-bag", title: "Сумка из канваса", description: "Вместительная сумка для покупок и прогулок.",
    price: 950, category: "accessories", gender: "women", sizes: ["One size"],
    image: "/products/bag.svg",
  },
  {
    slug: "kids-sneakers", title: "Детские кроссовки", description: "Лёгкие кроссовки для активных прогулок.",
    price: 2100, oldPrice: 2500, category: "shoes", gender: "kids", sizes: ["28", "29", "30", "31"],
    image: "/products/kids-shoes.svg",
  },
];

export async function seed(db: SeedDb) {
  for (const { image, ...product } of demoProducts) {
    const inserted = await db.insert(schema.products).values(product).onConflictDoNothing().returning();
    if (inserted[0]) {
      await db.insert(schema.productImages).values({ productId: inserted[0].id, url: image, position: 0 });
    }
  }
  await db.insert(schema.settings).values({ id: 1 }).onConflictDoNothing();
}

