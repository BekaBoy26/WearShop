import type { Metadata } from "next";
import Link from "next/link";
import { Text } from "@/components/language";

export const metadata: Metadata = {
  title: "Страница не найдена",
  description: "Такой страницы в магазине WearShop нет. Откройте каталог.",
};

export default function NotFound() {
  return (
    <main id="main-content" className="status-page">
      <h1><Text id="notFoundTitle" /></h1>
      <p><Text id="notFoundText" /></p>
      <div className="status-actions"><Link className="primary-link" href="/catalog"><Text id="openCatalog" /></Link></div>
    </main>
  );
}
