"use client";

import { Text } from "@/components/language";

// Чаще всего это недоступная база. retry заново запрашивает страницу с сервера.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="main-content" className="status-page">
      <h1><Text id="errorPageTitle" /></h1>
      <p role="alert"><Text id="errorPageText" /></p>
      <div className="status-actions">
        <button className="primary-link order-button" type="button" onClick={() => retry()}><Text id="retry" /></button>
        {/* Обычная ссылка: полная загрузка выводит из ошибки и на самой странице каталога. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="secondary-button" href="/catalog"><Text id="openCatalog" /></a>
      </div>
    </main>
  );
}
