import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProduct } from "@/db/products";
import { formatPrice } from "@/lib/price";
import { ProductOrder } from "@/components/product-order";
import { ProductGallery } from "@/components/product-gallery";
import { getStoreSettings } from "@/db/settings";
import { Text } from "@/components/language";
import { FavoriteButton } from "@/components/favorites";
import { openGraph } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return { title: "Товар не найден" };
  const images = product.images.filter((image) => /^https?:\/\//i.test(image));
  const description = product.description;
  return {
    title: product.title,
    description,
    alternates: { canonical: `/catalog/${encodeURIComponent(product.slug)}` },
    openGraph: {
      ...openGraph,
      title: `${product.title} — WearShop`,
      description,
      ...(images.length ? { images: [{ url: images[0], alt: product.title }] } : {}),
    },
    twitter: {
      card: images.length ? "summary_large_image" : "summary",
      title: `${product.title} — WearShop`,
      description,
      ...(images.length ? { images: [images[0]] } : {}),
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const store = await getStoreSettings();
  const discounted = product.oldPrice !== null && product.oldPrice > product.price;
  return (
    <main id="main-content">
      <Link className="back-link" href="/catalog">← <Text id="back" /></Link>
      <article className="product-detail">
        <ProductGallery key={product.id} images={product.images} title={product.title} />
        <div className="detail-info">
          <div className="detail-title"><h1>{product.title}</h1><FavoriteButton slug={product.slug} /></div>
          <p className="price detail-price">{formatPrice(product.price)} {discounted && <s>{formatPrice(product.oldPrice!)}</s>}</p>
          <p>{product.description}</p>
          <ProductOrder product={product} phone={store?.whatsapp ?? null} />
        </div>
      </article>
    </main>
  );
}
