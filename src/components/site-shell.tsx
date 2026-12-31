"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageSwitcher, useLanguage } from "./language";

export function SiteHeader() {
  const { t } = useLanguage();
  const pathname = usePathname();
  return (
    <header className="site-header">
      <a className="skip-link" href="#main-content">{t.skipToContent}</a>
      <div className="header-inner">
        <Link className="brand" href="/" aria-label={t.homeLabel}>WearShop<span>.</span></Link>
        <nav aria-label={t.navigation}>
          <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>{t.home}</Link>
          <Link href="/catalog" aria-current={pathname === "/catalog" ? "page" : pathname.startsWith("/catalog/") ? "location" : undefined}>{t.catalog}</Link>
          <Link href="/favorites" aria-current={pathname === "/favorites" ? "page" : undefined}>{t.favorites}</Link>
          <Link href="/#contacts">{t.contacts}</Link>
        </nav>
        <LanguageSwitcher />
      </div>
    </header>
  );
}

export function SiteFooter() {
  const { t } = useLanguage();
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <Link className="brand" href="/">WearShop<span>.</span></Link>
        <p>{t.footer}</p>
      </div>
    </footer>
  );
}
