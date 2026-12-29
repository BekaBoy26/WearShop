import "./load-env";
import { migrate } from "drizzle-orm/neon-http/migrator";
import { getDb } from "../src/db";

await migrate(getDb(process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL), { migrationsFolder: "./drizzle" });
console.log("Migrations applied");
