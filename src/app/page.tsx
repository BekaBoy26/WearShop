import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getProducts } from "@/db/products";
import { getStoreSettings } from "@/db/settings";
import { contactLinks, settingsFields } from "@/lib/settings-input";
import { ProductCard } from "@/components/product-card";
import { Text } from "@/components/language";

export const metadata: Metadata = {
  title: { absolute: "WearShop — одежда и обувь для всей семьи в Бишкеке" },
  description: "Семейный магазин в Бишкеке: новинки и скидки на одежду, обувь и аксессуары, заказ в WhatsApp.",
  alternates: { canonical: "/" },
};

export const dynamic = "force-dynamic";

export default async function Home() {
  const [products, store] = await Promise.all([getProducts(), getStoreSettings()]);
  const newProducts = products.filter((product) => product.isNew).slice(0, 4);
  const discounts = products.filter((product) => product.oldPrice !== null && product.oldPrice > product.price).slice(0, 4);
  const featured = newProducts.find((product) => product.images.length) ?? products.find((product) => product.images.length);
  const contacts = contactLinks(store);
  const contactNames = { whatsapp: "WhatsApp", instagram: "Instagram", telegram: "Telegram", mapUrl: <Text id="map" /> };
  const shownContacts = settingsFields.filter((field) => contacts[field]);
  return (
    <main id="main-content">
      <section className="hero">
        <div className="hero-copy">
          <p className="location"><Text id="city" /></p>
          <h1><Text id="hero" /></h1>
          <p><Text id="intro" /></p>
          <Link className="primary-link" href="/catalog"><Text id="browse" /></Link>
        </div>
        {featured && <div className="hero-image">
          <Image src={featured.images[0]} alt={featured.title} fill sizes="(max-width: 700px) 100vw, 50vw" />
        </div>}
      </section>
      {newProducts.length > 0 && <section className="home-section">
        <div className="section-heading"><h2><Text id="newItems" /></h2><Link href="/catalog"><Text id="allCatalog" /></Link></div>
        <div className="product-grid">{newProducts.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      </section>}
      {discounts.length > 0 && <section className="home-section">
        <div className="section-heading"><h2><Text id="saleItems" /></h2></div>
        <div className="product-grid">{discounts.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      </section>}
      <section className="home-section about-section" id="contacts">
        <div><h2><Text id="about" /></h2><p><Text id="aboutText" /></p></div>
        <div><h2><Text id="contacts" /></h2>
          <div className="contact-links">
            {shownContacts.map((field) => <a key={field} href={contacts[field]!} target="_blank" rel="noopener noreferrer">
              {contactNames[field]}
            </a>)}
          </div>
          {shownContacts.length === 0 && <p><Text id="contactsSoon" /></p>}
        </div>
      </section>
    </main>
  );
}
