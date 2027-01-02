"use client";

import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/db/products";
import { useLanguage } from "./language";
import { formatPrice } from "@/lib/price";
import { FavoriteButton } from "./favorites";
import { sizeLabel } from "@/lib/sizes";

export function ProductCard({ product }: { product: Product }) {
  const { t } = useLanguage();
  const discounted = product.oldPrice !== null && product.oldPrice > product.price;
  const content = (
    <>
      <div className="product-image">
        {product.images[0] && <Image src={product.images[0]} alt={product.title} fill sizes="(max-width: 600px) 45vw, 25vw" />}
        <div className="product-labels">
          {product.isNew && <span>{t.newLabel}</span>}
          {discounted && <span>{t.saleLabel}</span>}
        </div>
      </div>
      <div className="product-info">
        <h3>{product.title}</h3>
        <p className="price">{formatPrice(product.price)} {discounted && <s>{formatPrice(product.oldPrice!)}</s>}</p>
        <p className="sizes">{t.sizes}: {product.sizes.length ? product.sizes.map((size) => sizeLabel(size, t)).join(", ") : t.unavailable}</p>
      </div>
    </>
  );
  return (
    <article className="product-card">
      <Link className="card-link" href={"/catalog/" + encodeURIComponent(product.slug)}>{content}</Link>
      <FavoriteButton slug={product.slug} />
    </article>
  );
}
