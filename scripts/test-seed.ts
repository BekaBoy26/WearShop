import { strict as assert } from "node:assert";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/db/schema";
import { demoProducts, seed } from "../src/db/seed";

const client = new PGlite();
try {
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  await seed(db);
  await seed(db);
  assert.equal((await db.select().from(schema.products)).length, demoProducts.length);
  assert.equal((await db.select().from(schema.productImages)).length, demoProducts.length);
  assert.equal((await db.select().from(schema.settings)).length, 1);
  console.log("Demo seed verified");
} finally {
  await client.close();
}
