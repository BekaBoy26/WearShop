import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/db/products";

export function formatPrice(price: number) {
  return new Intl.NumberFormat("ru-RU").format(price) + " сом";
}

export function ProductCard({ product, catalogLink = false }: { product: Product; catalogLink?: boolean }) {
  const discounted = product.oldPrice !== null && product.oldPrice > product.price;
  const content = (
    <>
      <div className="product-image">
        {product.images[0] && <Image src={product.images[0]} alt={product.title} fill sizes="(max-width: 600px) 45vw, 25vw" unoptimized />}
        <div className="product-labels">
          {product.isNew && <span>Новинка</span>}
          {discounted && <span>Скидка</span>}
        </div>
      </div>
      <div className="product-info">
        <h3>{product.title}</h3>
        <p className="price">{formatPrice(product.price)} {discounted && <s>{formatPrice(product.oldPrice!)}</s>}</p>
        <p className="sizes">Размеры: {product.sizes.length ? product.sizes.join(", ") : "нет в наличии"}</p>
      </div>
    </>
  );
  return (
    <article className="product-card" id={product.slug}>
      {catalogLink ? <Link className="card-link" href={"/catalog#" + product.slug}>{content}</Link> : content}
    </article>
  );
}
