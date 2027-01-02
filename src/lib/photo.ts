// Правила фото товара. Без Next и SDK: нужны серверу, браузеру и тестам.
import type { TranslationKey } from "./translations";

export const maxPhotoBytes = 300 * 1024;
export const maxProductPhotos = 10;

// Ошибки сервера и ошибки, которые видит только браузер (unreadable, failed).
export type PhotoFailure = "invalid" | "limit" | "missing" | "missingPhoto" | "notConfigured" | "storage" | "database";
export type PhotoIssue = PhotoFailure | "unreadable" | "failed";

export const photoErrorKeys: Record<PhotoIssue, TranslationKey> = {
  unreadable: "errorPhotoUnreadable", failed: "errorPhotoFailed", invalid: "errorPhotoInvalid", limit: "errorPhotoLimit",
  missing: "errorMissing", missingPhoto: "errorPhotoMissing", notConfigured: "errorPhotoNotConfigured",
  storage: "errorPhotoStorage", database: "errorDatabase",
};

// Размеры JPEG из заголовка или null, если это не похоже на целый JPEG. Пиксели не декодируются.
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  const end = bytes.length - 2;
  if (end < 2 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[end] !== 0xff || bytes[end + 1] !== 0xd9) return null;
  const number = (at: number) => (bytes[at] << 8) | bytes[at + 1];
  let size: { width: number; height: number } | null = null;
  for (let at = 2; at + 4 <= end;) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at++; continue; }
    const length = number(at + 2);
    if (length < 2 || at + 2 + length > end) return null;
    // Дальше идут сжатые данные: заголовок кадра уже должен был встретиться.
    if (marker === 0xda) return size;
    // SOF0–SOF15, кроме DHT (C4), JPG (C8) и DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (length < 8) return null;
      size = { height: number(at + 5), width: number(at + 7) };
      if (!size.width || !size.height) return null;
    }
    at += 2 + length;
  }
  return null;
}

// Только такие адреса удаляются через Blob. Демо-картинки /products/*.svg сюда не попадают.
export function isStoredPhoto(url: string) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}
