import "server-only";
import { del, put } from "@vercel/blob";
import { isStoredPhoto } from "./photo";

// Доступ SDK берёт из окружения сам: OIDC вместе с BLOB_STORE_ID или BLOB_READ_WRITE_TOKEN.
export function photoStorageReady() {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

// Без ограничения SDK повторяет запрос при сбое сервиса много минут.
const abortSignal = () => AbortSignal.timeout(15_000);

export function logStorageError(error: unknown) {
  console.error("Ошибка хранилища фото:", error instanceof Error ? error.message : error);
}

export async function putPhoto(productId: number, photo: Blob) {
  const { url } = await put(`products/${productId}/${crypto.randomUUID()}.jpg`, photo, {
    access: "public", contentType: "image/jpeg", abortSignal: abortSignal(),
  });
  return url;
}

// Запись в базе уже удалена, поэтому сбой только пишется в лог: лишний файл не мешает покупателям.
export async function removePhotos(urls: string[]) {
  const stored = urls.filter(isStoredPhoto);
  if (!stored.length) return;
  try {
    await del(stored, { abortSignal: abortSignal() });
  } catch (error) {
    logStorageError(error);
  }
}
