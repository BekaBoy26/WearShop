"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { findAdminByEmail, normalizeEmail } from "@/db/admins";
import { authProblem, logDatabaseError, startSession, type AuthProblem } from "@/lib/auth";
import { dummyPasswordHash, verifyPassword } from "@/lib/password";

export type LoginState = { error: AuthProblem | "invalid" | null; email: string };

export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  const problem = authProblem();
  if (problem) return { error: problem, email };
  let admin;
  try {
    admin = await findAdminByEmail(getDb(), email);
  } catch (error) {
    logDatabaseError(error);
    return { error: "database", email };
  }
  const valid = await verifyPassword(password, admin?.passwordHash ?? dummyPasswordHash);
  if (!admin || !valid) return { error: "invalid", email };
  await startSession(admin);
  redirect("/admin");
}
