import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db";
import { readAllProducts } from "@/db/products-admin";
import { logDatabaseError, requireAdmin } from "@/lib/auth";
import { AdminProductList } from "@/components/admin-product-list";
import { Text } from "@/components/language";

export const metadata: Metadata = { title: "Товары", description: "Список товаров: изменить, скрыть или удалить." };

export default async function AdminProductsPage() {
  await requireAdmin();
  const products = await readAllProducts(getDb()).catch((error) => { logDatabaseError(error); return null; });
  return <>
    <div className="admin-heading">
      <h1><Text id="adminProducts" /></h1>
      <Link className="primary-link" href="/admin/products/new"><Text id="addProduct" /></Link>
    </div>
    {products ? <AdminProductList products={products} /> : <p className="form-error" role="alert"><Text id="errorLoad" /></p>}
  </>;
}
