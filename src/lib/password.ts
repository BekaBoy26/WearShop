import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

// Формат: scrypt$N$r$p$соль$ключ (соль и ключ в base64url).
const N = 32768, r = 8, p = 3, saltLength = 16, keyLength = 64;

function derive(password: string, salt: Buffer, length: number, options: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, length, { ...options, maxmem: 128 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

function format(salt: Buffer, key: Buffer) {
  return ["scrypt", N, r, p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function hashPassword(password: string) {
  const salt = randomBytes(saltLength);
  return format(salt, await derive(password, salt, keyLength, { N, r, p }));
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, cost, blockSize, parallel, salt, key, ...rest] = stored.split("$");
  if (scheme !== "scrypt" || !key || rest.length) return false;
  const expected = Buffer.from(key, "base64url");
  if (expected.length < 32) return false;
  try {
    const actual = await derive(password, Buffer.from(salt, "base64url"), expected.length,
      { N: Number(cost), r: Number(blockSize), p: Number(parallel) });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// Проверяется вместо хэша несуществующего админа, чтобы по времени ответа нельзя было угадать email.
export const dummyPasswordHash = format(randomBytes(saltLength), randomBytes(keyLength));
