import type { Metadata } from "next";
import { AdminNav } from "@/components/admin-nav";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// Доступ проверяет каждая страница сама: layout не перерисовывается при переходах.
export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <main id="main-content"><AdminNav />{children}</main>;
}
