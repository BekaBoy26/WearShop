"use client";

import Link from "next/link";
import { LanguageSwitcher, useLanguage } from "./language";

export function SiteHeader() {
  const { t } = useLanguage();
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" href="/" aria-label={t.homeLabel}>WearShop<span>.</span></Link>
        <nav aria-label={t.navigation}>
          <Link href="/">{t.home}</Link>
          <Link href="/catalog">{t.catalog}</Link>
          <Link href="/favorites">{t.favorites}</Link>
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
