import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { findAdminById } from "@/db/admins";
import { createSessionToken, getSessionSecret, matchesPassword, readSessionToken, sessionCookie, sessionSeconds } from "./session-token";

export type AuthProblem = "database" | "secret";

// Чего не хватает серверу для входа. Без настройки доступ закрыт.
export function authProblem(): AuthProblem | null {
  if (!process.env.DATABASE_URL) {
    console.error("Вход не работает: DATABASE_URL не задан");
    return "database";
  }
  try {
    getSessionSecret();
    return null;
  } catch (error) {
    console.error((error as Error).message);
    return "secret";
  }
}

// В сообщении drizzle есть параметры запроса, поэтому в лог идёт только причина.
export function logDatabaseError(error: unknown) {
  console.error("Ошибка базы при проверке входа:", error instanceof Error ? (error.cause ?? error.name) : error);
}

export async function getAdmin() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token || authProblem()) return null;
  const secret = getSessionSecret();
  const session = readSessionToken(token, secret);
  if (!session) return null;
  try {
    const admin = await findAdminById(getDb(), session.adminId);
    return admin && matchesPassword(session, admin.passwordHash, secret) ? { id: admin.id, email: admin.email } : null;
  } catch (error) {
    logDatabaseError(error);
    return null;
  }
}

// Вызывается в каждой странице /admin и в каждом серверном действии админки.
export async function requireAdmin() {
  return (await getAdmin()) ?? redirect("/login");
}

export async function startSession(admin: { id: number; passwordHash: string }) {
  (await cookies()).set(sessionCookie, createSessionToken(admin, getSessionSecret()), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: sessionSeconds,
  });
}

export async function endSession() {
  (await cookies()).delete(sessionCookie);
}
