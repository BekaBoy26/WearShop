import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Text } from "@/components/language";

export const metadata: Metadata = { title: "Товары" };

export default async function AdminProductsPage() {
  await requireAdmin();
  return <>
    <h1><Text id="adminProducts" /></h1>
    <p><Text id="adminProductsSoon" /></p>
  </>;
}
