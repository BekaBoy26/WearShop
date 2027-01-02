"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/admin/actions";
import { useLanguage } from "./language";

export function AdminNav() {
  const { t } = useLanguage();
  const pathname = usePathname();
  return (
    <div className="admin-bar">
      <nav aria-label={t.adminNavigation}>
        <Link href="/admin" aria-current={pathname === "/admin" ? "page" : pathname.startsWith("/admin/products/") ? "location" : undefined}>{t.adminProducts}</Link>
        <Link href="/admin/settings" aria-current={pathname === "/admin/settings" ? "page" : undefined}>{t.adminSettings}</Link>
      </nav>
      <form action={logout}><button className="secondary-button" type="submit">{t.signOut}</button></form>
    </div>
  );
}
