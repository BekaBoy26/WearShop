import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { readProductById } from "@/db/products-admin";
import { logDatabaseError, requireAdmin } from "@/lib/auth";
import { parseProductId } from "@/lib/product-input";
import { ProductForm } from "@/components/product-form";
import { Text } from "@/components/language";

export const metadata: Metadata = { title: "Изменить товар" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = parseProductId((await params).id);
  if (!id) notFound();
  const product = await readProductById(getDb(), id).catch((error) => { logDatabaseError(error); return undefined; });
  if (product === null) notFound();
  return <>
    <Link className="back-link" href="/admin">← <Text id="backToProducts" /></Link>
    <h1><Text id="editProduct" /></h1>
    {/* Блок фото добавится отдельной секцией рядом с формой. */}
    {product ? <ProductForm key={product.id} id={product.id} initial={{
      title: product.title, description: product.description, price: String(product.price),
      oldPrice: product.oldPrice === null ? "" : String(product.oldPrice), category: product.category,
      gender: product.gender, sizes: product.sizes, isNew: product.isNew, isHidden: product.isHidden,
    }} /> : <p className="form-error" role="alert"><Text id="errorLoad" /></p>}
  </>;
}
