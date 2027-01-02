import { eq } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { getDb } from "./index";
import * as schema from "./schema";
import type { SettingsValues } from "../lib/settings-input";

type SettingsDb = NeonHttpDatabase<typeof schema> | PgliteDatabase<typeof schema>;

const { settings } = schema;

export async function readSettings(db: SettingsDb) {
  const [store] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  return store ?? null;
}

// Настройки — одна строка с id 1, её может ещё не быть.
export async function saveSettings(db: SettingsDb, values: SettingsValues) {
  await db.insert(settings).values({ id: 1, ...values }).onConflictDoUpdate({ target: settings.id, set: values });
}

export async function getStoreSettings() {
  if (!process.env.DATABASE_URL) return null;
  return readSettings(getDb());
}
