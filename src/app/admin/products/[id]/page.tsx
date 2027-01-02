import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { readProductById, readProductImages } from "@/db/products-admin";
import { logDatabaseError, requireAdmin } from "@/lib/auth";
import { photoErrorKeys, type PhotoIssue } from "@/lib/photo";
import { parseProductId } from "@/lib/product-input";
import { ProductForm } from "@/components/product-form";
import { PhotoManager } from "@/components/photo-manager";
import { Text } from "@/components/language";

export const metadata: Metadata = { title: "Изменить товар", description: "Название, цена, размеры и фото товара." };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ photos?: string | string[] }> };

export default async function EditProductPage({ params, searchParams }: Props) {
  await requireAdmin();
  const id = parseProductId((await params).id);
  if (!id) notFound();
  const db = getDb();
  const [product, photos] = await Promise.all([readProductById(db, id), readProductImages(db, id)])
    .catch((error) => { logDatabaseError(error); return [undefined, []] as const; });
  if (product === null) notFound();
  // Почему не загрузились фото только что созданного товара.
  const { photos: query } = await searchParams;
  const issue = typeof query === "string" && Object.hasOwn(photoErrorKeys, query) ? photoErrorKeys[query as PhotoIssue] : null;
  return <>
    <Link className="back-link" href="/admin">← <Text id="backToProducts" /></Link>
    <h1><Text id="editProduct" /></h1>
    {issue && <p className="form-error photo-notice" role="alert"><Text id="photosPartial" /> <Text id={issue} /></p>}
    {product ? <>
      <ProductForm key={product.id} id={product.id} initial={{
        title: product.title, description: product.description, price: String(product.price),
        oldPrice: product.oldPrice === null ? "" : String(product.oldPrice), category: product.category,
        gender: product.gender, sizes: product.sizes, isNew: product.isNew, isHidden: product.isHidden,
      }} />
      <PhotoManager key={`photos-${product.id}`} productId={product.id} photos={[...photos]} />
    </> : <p className="form-error" role="alert"><Text id="errorLoad" /></p>}
  </>;
}
