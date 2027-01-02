"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { addProductImage, deleteProductImage, readProductById, setCoverImage } from "@/db/products-admin";
import { logDatabaseError, requireAdmin } from "@/lib/auth";
import { jpegSize, maxPhotoBytes, maxProductPhotos, type PhotoFailure } from "@/lib/photo";
import { logStorageError, photoStorageReady, putPhoto, removePhotos } from "@/lib/photo-storage";
import { parseProductId } from "@/lib/product-input";

// Действия доступны прямым POST: сначала requireAdmin, аргументам и файлу не верим.
// Один файл на запрос, имя файла от клиента не используется.
export async function uploadPhotoAction(productId: number, data: FormData): Promise<PhotoFailure | null> {
  await requireAdmin();
  const id = parseProductId(productId);
  if (!id) return "missing";
  const photo = data instanceof FormData ? data.get("photo") : null;
  if (!(photo instanceof Blob) || !photo.size || photo.size > maxPhotoBytes) return "invalid";
  if (!jpegSize(new Uint8Array(await photo.arrayBuffer()))) return "invalid";
  if (!photoStorageReady()) return "notConfigured";
  try {
    const product = await readProductById(getDb(), id);
    if (!product) return "missing";
    if (product.images.length >= maxProductPhotos) return "limit";
  } catch (error) {
    logDatabaseError(error);
    return "database";
  }

  let url: string;
  try {
    url = await putPhoto(id, photo);
  } catch (error) {
    logStorageError(error);
    return "storage";
  }
  try {
    await addProductImage(getDb(), id, url);
  } catch (error) {
    logDatabaseError(error);
    // Без записи в базе файл никому не виден.
    await removePhotos([url]);
    return "database";
  }
  revalidatePath("/", "layout");
  return null;
}

export async function deletePhotoAction(imageId: number): Promise<PhotoFailure | null> {
  await requireAdmin();
  const id = parseProductId(imageId);
  if (!id) return "missingPhoto";
  let url: string | null;
  try {
    url = await deleteProductImage(getDb(), id);
  } catch (error) {
    logDatabaseError(error);
    return "database";
  }
  revalidatePath("/", "layout");
  if (url === null) return "missingPhoto";
  await removePhotos([url]);
  return null;
}

export async function setCoverPhotoAction(imageId: number): Promise<PhotoFailure | null> {
  await requireAdmin();
  const id = parseProductId(imageId);
  if (!id) return "missingPhoto";
  try {
    if (!(await setCoverImage(getDb(), id))) return "missingPhoto";
  } catch (error) {
    logDatabaseError(error);
    return "database";
  }
  revalidatePath("/", "layout");
  return null;
}
