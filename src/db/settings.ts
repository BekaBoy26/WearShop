import { eq } from "drizzle-orm";
import { getDb } from "./index";
import { settings } from "./schema";

export async function getStoreSettings() {
  if (!process.env.DATABASE_URL) return null;
  const [store] = await getDb().select().from(settings).where(eq(settings.id, 1)).limit(1);
  return store ?? null;
}
