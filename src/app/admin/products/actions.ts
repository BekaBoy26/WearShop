"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { createProduct, deleteProduct, readProductById, setProductHidden, updateProduct } from "@/db/products-admin";
import { logDatabaseError, requireAdmin } from "@/lib/auth";
import { removePhotos } from "@/lib/photo-storage";
import { parseProductId, readProductForm, validateProduct, type ProductDraft, type ProductError, type ProductValues } from "@/lib/product-input";

export type ProductFailure = "database" | "missing" | null;
export type ProductFormState = { errors: ProductError[]; failure: ProductFailure; draft: ProductDraft | null; createdId?: number };

// Действия доступны прямым POST, поэтому каждое начинает с requireAdmin и не верит аргументам.
async function write(change: () => Promise<boolean>): Promise<ProductFailure> {
  try {
    if (!(await change())) return "missing";
  } catch (error) {
    logDatabaseError(error);
    return "database";
  }
  revalidatePath("/", "layout");
  return null;
}

// null — товар записан.
async function save(formData: FormData, change: (values: ProductValues) => Promise<boolean>): Promise<ProductFormState | null> {
  const draft = readProductForm(formData);
  const result = validateProduct(draft);
  if ("errors" in result) return { errors: result.errors, failure: null, draft };
  const failure = await write(() => change(result.values));
  return failure ? { errors: [], failure, draft } : null;
}

export async function createProductAction(_previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
  await requireAdmin();
  let createdId = 0;
  const problem = await save(formData, async (values) => Boolean(createdId = (await createProduct(getDb(), values)).id));
  if (problem) return problem;
  // Если выбраны фото, браузер остаётся на форме и догружает файлы к новому товару.
  if (formData.has("withPhotos")) return { errors: [], failure: null, draft: readProductForm(formData), createdId };
  redirect("/admin");
}

export async function updateProductAction(id: number, _previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
  await requireAdmin();
  const productId = parseProductId(id);
  if (!productId) return { errors: [], failure: "missing", draft: readProductForm(formData) };
  return (await save(formData, (values) => updateProduct(getDb(), productId, values))) ?? redirect("/admin");
}

export async function setProductHiddenAction(id: number, hidden: boolean): Promise<ProductFailure> {
  await requireAdmin();
  const productId = parseProductId(id);
  if (!productId || typeof hidden !== "boolean") return "missing";
  return write(() => setProductHidden(getDb(), productId, hidden));
}

export async function deleteProductAction(id: number): Promise<ProductFailure> {
  await requireAdmin();
  const productId = parseProductId(id);
  if (!productId) return "missing";
  return write(async () => {
    const db = getDb();
    // Адреса нужны до удаления: записи о фото уйдут каскадом.
    const urls = (await readProductById(db, productId))?.images ?? [];
    if (!(await deleteProduct(db, productId))) return false;
    await removePhotos(urls);
    return true;
  });
}
