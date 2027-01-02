import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/db/schema";
import { findAdminByEmail, findAdminById, upsertAdmin } from "../src/db/admins";
import { dummyPasswordHash, hashPassword, verifyPassword } from "../src/lib/password";
import { createSessionToken, getSessionSecret, matchesPassword, readSessionToken, sessionSeconds } from "../src/lib/session-token";

const password = "correct-horse-battery";
const hash = await hashPassword(password);
assert.match(hash, /^scrypt\$32768\$8\$3\$[\w-]{22}\$[\w-]{86}$/);
assert.notEqual(await hashPassword(password), hash);
assert.equal(await verifyPassword(password, hash), true);
assert.equal(await verifyPassword("correct-horse-batterY", hash), false);
assert.equal(await verifyPassword(password, dummyPasswordHash), false);
for (const broken of ["", password, "scrypt$1$2", `${hash}$extra`, hash.replace("32768", "3"), hash.slice(0, -60)]) {
  assert.equal(await verifyPassword(password, broken), false, broken);
}

assert.throws(() => getSessionSecret(""), /SESSION_SECRET/);
assert.throws(() => getSessionSecret("x".repeat(31)), /SESSION_SECRET/);
const secret = getSessionSecret("s".repeat(32));

const now = Date.now();
const token = createSessionToken({ id: 7, passwordHash: hash }, secret, now);
const session = readSessionToken(token, secret, now)!;
assert.equal(session.adminId, 7);
assert.equal(matchesPassword(session, hash, secret), true);
assert.equal(matchesPassword(session, await hashPassword(password), secret), false);
assert.ok(!token.includes(hash.split("$")[5]), "Хэш не должен попадать в cookie");
assert.ok(readSessionToken(token, secret, now + (sessionSeconds - 5) * 1000));
assert.equal(readSessionToken(token, secret, now + sessionSeconds * 1000), null);
assert.equal(readSessionToken(token, "t".repeat(32), now), null);
const [id, expires, print, signature] = token.split(".");
for (const forged of [
  "", "garbage", `${token}.extra`, `${id}.${expires}.${print}.`,
  `8.${expires}.${print}.${signature}`,
  `${id}.${Number(expires) + 1}.${print}.${signature}`,
  `${id}.${expires}.${print}x.${signature}`,
  `${id}.${expires}.${print}.${signature.slice(0, -2)}`,
]) assert.equal(readSessionToken(forged, secret, now), null, forged);

const client = new PGlite();
try {
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  await assert.rejects(upsertAdmin(db, "not-an-email", password), /email/);
  await assert.rejects(upsertAdmin(db, "owner@example.test", "short-pass1"), /12/);
  assert.equal((await db.select().from(schema.admins)).length, 0);

  await upsertAdmin(db, "  Owner@Example.Test ", password);
  const created = (await findAdminByEmail(db, "OWNER@example.test"))!;
  assert.equal(created.email, "owner@example.test");
  assert.equal(await verifyPassword(password, created.passwordHash), true);
  const oldSession = readSessionToken(createSessionToken(created, secret), secret)!;

  await upsertAdmin(db, "owner@example.test", "another-long-password");
  assert.equal((await db.select().from(schema.admins)).length, 1);
  const updated = (await findAdminById(db, created.id))!;
  assert.equal(await verifyPassword(password, updated.passwordHash), false);
  assert.equal(await verifyPassword("another-long-password", updated.passwordHash), true);
  assert.equal(matchesPassword(oldSession, updated.passwordHash, secret), false);
  assert.equal(await findAdminByEmail(db, "nobody@example.test"), null);
  console.log("Вход и сессии проверены");
} finally {
  await client.close();
}
