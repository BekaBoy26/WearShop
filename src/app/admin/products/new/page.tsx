import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { ProductForm } from "@/components/product-form";
import { Text } from "@/components/language";

export const metadata: Metadata = { title: "Новый товар", description: "Добавление товара с фотографиями." };

export default async function NewProductPage() {
  await requireAdmin();
  return <>
    <Link className="back-link" href="/admin">← <Text id="backToProducts" /></Link>
    <h1><Text id="newProduct" /></h1>
    <ProductForm />
  </>;
}
