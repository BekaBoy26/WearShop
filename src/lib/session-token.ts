import { createHmac, timingSafeEqual } from "node:crypto";

export const sessionCookie = "wearshop-session";
export const sessionSeconds = 7 * 24 * 60 * 60;

export function getSessionSecret(value = process.env.SESSION_SECRET) {
  if (!value || value.length < 32) throw new Error("SESSION_SECRET должен быть задан и содержать не меньше 32 символов");
  return value;
}

function sign(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

function same(actual: string, expected: string) {
  const a = Buffer.from(actual), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Отпечаток меняется вместе с паролем и гасит выданные раньше сессии.
function fingerprint(passwordHash: string, secret: string) {
  return sign(`password:${passwordHash}`, secret);
}

export function createSessionToken(admin: { id: number; passwordHash: string }, secret: string, now = Date.now()) {
  const payload = `${admin.id}.${Math.floor(now / 1000) + sessionSeconds}.${fingerprint(admin.passwordHash, secret)}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function readSessionToken(token: string, secret: string, now = Date.now()) {
  const [id, expires, print, signature, ...rest] = token.split(".");
  if (!signature || rest.length || !same(signature, sign(`${id}.${expires}.${print}`, secret))) return null;
  if (Number(expires) * 1000 <= now) return null;
  return { adminId: Number(id), fingerprint: print };
}

export function matchesPassword(session: { fingerprint: string }, passwordHash: string, secret: string) {
  return same(session.fingerprint, fingerprint(passwordHash, secret));
}
