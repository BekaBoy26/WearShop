import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" href="/" aria-label="WearShop, главная">WearShop<span>.</span></Link>
        <nav aria-label="Основная навигация">
          <Link href="/">Главная</Link>
          <Link href="/catalog">Каталог</Link>
          <Link href="/#contacts">Контакты</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <Link className="brand" href="/">WearShop<span>.</span></Link>
        <p>Семейный магазин одежды и обуви · Бишкек</p>
      </div>
    </footer>
  );
}
