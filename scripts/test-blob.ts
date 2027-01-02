// Сверка с настоящим Vercel Blob: загрузить маленький JPEG, скачать по публичной ссылке, удалить.
// Запуск: npm run blob:test с BLOB_READ_WRITE_TOKEN (или BLOB_STORE_ID и VERCEL_OIDC_TOKEN) в .env.local.
import "./load-env";
import assert from "node:assert/strict";
import { del, put } from "@vercel/blob";
import { isStoredPhoto } from "../src/lib/photo";
import { tinyJpeg } from "./tiny-jpeg";

if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
  console.error("Хранилище не настроено: задайте BLOB_READ_WRITE_TOKEN в .env.local (см. .env.example).");
  process.exit(1);
}

const { url } = await put(`products/blob-test/${crypto.randomUUID()}.jpg`, tinyJpeg, {
  access: "public", contentType: "image/jpeg", abortSignal: AbortSignal.timeout(30_000),
});
try {
  assert.ok(isStoredPhoto(url), `Неожиданный адрес файла: ${url}`);
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, "Файл не открывается по публичной ссылке");
  assert.equal(response.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), tinyJpeg, "Скачан другой файл");
} finally {
  await del(url, { abortSignal: AbortSignal.timeout(30_000) });
}
console.log("Vercel Blob проверен: загрузка, публичная ссылка и удаление работают");
