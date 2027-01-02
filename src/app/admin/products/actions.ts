"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { createProduct, deleteProduct, setProductHidden, updateProduct } from "@/db/products-admin";
import { logDatabaseError, requireAdmin } from "@/lib/auth";
import { parseProductId, readProductForm, validateProduct, type ProductDraft, type ProductError, type ProductValues } from "@/lib/product-input";

export type ProductFailure = "database" | "missing" | null;
export type ProductFormState = { errors: ProductError[]; failure: ProductFailure; draft: ProductDraft | null };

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

async function save(formData: FormData, change: (values: ProductValues) => Promise<boolean>): Promise<ProductFormState> {
  const draft = readProductForm(formData);
  const result = validateProduct(draft);
  if ("errors" in result) return { errors: result.errors, failure: null, draft };
  const failure = await write(() => change(result.values));
  if (failure) return { errors: [], failure, draft };
  redirect("/admin");
}

export async function createProductAction(_previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
  await requireAdmin();
  return save(formData, async (values) => Boolean(await createProduct(getDb(), values)));
}

export async function updateProductAction(id: number, _previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
  await requireAdmin();
  const productId = parseProductId(id);
  if (!productId) return { errors: [], failure: "missing", draft: readProductForm(formData) };
  return save(formData, (values) => updateProduct(getDb(), productId, values));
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
  return write(() => deleteProduct(getDb(), productId));
}
