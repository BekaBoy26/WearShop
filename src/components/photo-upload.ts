import { uploadPhotoAction } from "@/app/admin/products/photo-actions";
import type { PhotoIssue } from "@/lib/photo";

// Один файл — один запрос. Сорванный запрос — ошибка этого файла, а не всей очереди.
export async function sendPhoto(productId: number, photo: File): Promise<PhotoIssue | null> {
  const data = new FormData();
  data.set("photo", photo);
  try {
    return await uploadPhotoAction(productId, data);
  } catch {
    return "failed";
  }
}
