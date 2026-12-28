import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProduct } from "@/db/products";
import { formatPrice } from "@/lib/price";
import { ProductOrder } from "@/components/product-order";
import { getStoreSettings } from "@/db/settings";
import { Text } from "@/components/language";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  return product ? { title: `${product.title} — WearShop`, description: product.description } : { title: "Товар не найден — WearShop" };
}

export default async function ProductPage({ params }: Props) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const store = await getStoreSettings();
  const discounted = product.oldPrice !== null && product.oldPrice > product.price;
  return (
    <main>
      <Link className="back-link" href="/catalog">← <Text id="back" /></Link>
      <article className="product-detail">
        <div className="detail-gallery">
          {product.images.map((src, index) => <div className="detail-image" key={`${src}-${index}`}>
            <Image src={src} alt={product.title} fill sizes="(max-width: 700px) 100vw, 50vw" unoptimized />
          </div>)}
        </div>
        <div className="detail-info">
          <h1>{product.title}</h1>
          <p className="price detail-price">{formatPrice(product.price)} {discounted && <s>{formatPrice(product.oldPrice!)}</s>}</p>
          <p>{product.description}</p>
          <ProductOrder product={product} phone={store?.whatsapp ?? null} />
        </div>
      </article>
    </main>
  );
}
