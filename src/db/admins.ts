import { eq } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { hashPassword } from "../lib/password";

type AdminDb = NeonHttpDatabase<typeof schema> | PgliteDatabase<typeof schema>;

export const minPasswordLength = 12;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function findAdminByEmail(db: AdminDb, email: string) {
  const [admin] = await db.select().from(schema.admins).where(eq(schema.admins.email, normalizeEmail(email))).limit(1);
  return admin ?? null;
}

export async function findAdminById(db: AdminDb, id: number) {
  const [admin] = await db.select().from(schema.admins).where(eq(schema.admins.id, id)).limit(1);
  return admin ?? null;
}

export function checkAdminCredentials(email: string, password: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email))) throw new Error("Укажите корректный email");
  if (password.length < minPasswordLength) throw new Error(`Пароль должен быть не короче ${minPasswordLength} символов`);
}

// Создаёт админа или меняет пароль существующего.
export async function upsertAdmin(db: AdminDb, email: string, password: string) {
  checkAdminCredentials(email, password);
  const passwordHash = await hashPassword(password);
  await db.insert(schema.admins).values({ email: normalizeEmail(email), passwordHash })
    .onConflictDoUpdate({ target: schema.admins.email, set: { passwordHash } });
}
