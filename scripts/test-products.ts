import { strict as assert } from "node:assert";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/db/schema";
import { demoProducts, seed } from "../src/db/seed";
import { readProducts } from "../src/db/products";

const client = new PGlite();
try {
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  await seed(db);
  const products = await readProducts(db);
  assert.equal(products.length, demoProducts.length);
  assert.equal(products[0].images.length, 1);
  await db.insert(schema.productImages).values({ productId: products[0].id, url: "/second.svg", position: 1 });
  assert.equal((await readProducts(db, products[0].slug))[0].images[1], "/second.svg");
  await db.update(schema.products).set({ isHidden: true });
  assert.equal((await readProducts(db)).length, 0);
  console.log("Product reading verified");
} finally {
  await client.close();
}
