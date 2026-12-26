import Image from "next/image";
import Link from "next/link";
import { getProducts } from "@/db/products";
import { getStoreSettings } from "@/db/settings";
import { ProductCard } from "@/components/product-card";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [products, store] = await Promise.all([getProducts(), getStoreSettings()]);
  const newProducts = products.filter((product) => product.isNew).slice(0, 4);
  const discounts = products.filter((product) => product.oldPrice !== null && product.oldPrice > product.price).slice(0, 4);
  const featured = newProducts.find((product) => product.images.length) ?? products.find((product) => product.images.length);
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <p className="location">Бишкек</p>
          <h1>Одежда для всей семьи</h1>
          <p>Одежда, обувь и аксессуары на каждый день. Выберите товар и закажите в WhatsApp.</p>
          <Link className="primary-link" href="/catalog">Смотреть каталог</Link>
        </div>
        {featured && <div className="hero-image">
          <Image src={featured.images[0]} alt={featured.title} fill sizes="(max-width: 700px) 100vw, 50vw" unoptimized />
        </div>}
      </section>
      {newProducts.length > 0 && <section className="home-section">
        <div className="section-heading"><h2>Новинки</h2><Link href="/catalog">Весь каталог</Link></div>
        <div className="product-grid">{newProducts.map((product) => <ProductCard key={product.id} product={product} catalogLink />)}</div>
      </section>}
      {discounts.length > 0 && <section className="home-section">
        <div className="section-heading"><h2>Со скидкой</h2></div>
        <div className="product-grid">{discounts.map((product) => <ProductCard key={product.id} product={product} catalogLink />)}</div>
      </section>}
      <section className="home-section about-section" id="contacts">
        <div><h2>О магазине</h2><p>WearShop — семейный магазин одежды, обуви и аксессуаров в Бишкеке.</p></div>
        <div><h2>Контакты</h2>
          <div className="contact-links">
            {store?.whatsapp && <a href={"https://wa.me/" + store.whatsapp.replace(/\D/g, "")}>WhatsApp</a>}
            {store?.instagram && <a href={store.instagram}>Instagram</a>}
            {store?.telegram && <a href={store.telegram}>Telegram</a>}
            {store?.mapUrl && <a href={store.mapUrl}>Мы на карте</a>}
          </div>
          {!store?.whatsapp && !store?.instagram && !store?.telegram && !store?.mapUrl && <p>Контакты магазина скоро появятся здесь.</p>}
        </div>
      </section>
    </main>
  );
}
