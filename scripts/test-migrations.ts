import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { admins, productImages, products, settings } from "../src/db/schema";

const client = new PGlite();
try {
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "./drizzle" });
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.select().from(products);
  await db.select().from(productImages);
  await db.select().from(admins);
  await db.select().from(settings);
  console.log("PostgreSQL migrations verified");
} finally {
  await client.close();
}
