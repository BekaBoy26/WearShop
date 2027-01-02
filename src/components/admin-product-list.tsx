"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useState } from "react";
import { deleteProductAction, setProductHiddenAction, type ProductFailure } from "@/app/admin/products/actions";
import type { Product } from "@/db/products";
import { formatPrice } from "@/lib/price";
import { sizeLabel } from "@/lib/sizes";
import { useLanguage } from "./language";

function AdminProduct({ product }: { product: Product }) {
  const { t } = useLanguage();
  const [confirming, setConfirming] = useState(false);
  const [hideFailure, toggleHidden, toggling] = useActionState<ProductFailure>(
    setProductHiddenAction.bind(null, product.id, !product.isHidden), null);
  const [removeFailure, remove, removing] = useActionState<ProductFailure>(deleteProductAction.bind(null, product.id), null);
  const failure = hideFailure ?? removeFailure;
  const discounted = product.oldPrice !== null && product.oldPrice > product.price;
  const titleId = `product-${product.id}`;

  return <li>
    <article className="admin-product" aria-labelledby={titleId}>
      <div className="admin-product-image">
        {product.images[0] && <Image src={product.images[0]} alt="" fill sizes="96px" />}
      </div>
      <div className="admin-product-info">
        <h2 id={titleId}>{product.title}</h2>
        <p className="price">{formatPrice(product.price)} {product.oldPrice !== null && <s>{formatPrice(product.oldPrice)}</s>}</p>
        <p className="admin-labels">
          {product.isNew && <span>{t.newLabel}</span>}
          {discounted && <span>{t.saleLabel}</span>}
          {product.isHidden && <span className="hidden-label">{t.hiddenLabel}</span>}
        </p>
        <p className="sizes">{t[product.category]} · {t[product.gender]}</p>
        <p className="sizes">{t.sizes}: {product.sizes.length ? product.sizes.map((size) => sizeLabel(size, t)).join(", ") : t.unavailable}</p>
      </div>
      <div className="admin-product-actions">
        {confirming ? <>
          <p role="alert">{t.removeQuestion}</p>
          <form action={remove}><button className="secondary-button danger-button" type="submit" disabled={removing}>{t.removeConfirm}</button></form>
          <button className="secondary-button" type="button" autoFocus onClick={() => setConfirming(false)}>{t.cancel}</button>
        </> : <>
          <Link className="secondary-button" href={`/admin/products/${product.id}`}>{t.edit}</Link>
          <form action={toggleHidden}><button className="secondary-button" type="submit" disabled={toggling}>{product.isHidden ? t.show : t.hide}</button></form>
          <button className="secondary-button danger-button" type="button" onClick={() => setConfirming(true)}>{t.remove}</button>
        </>}
        {failure && <p className="form-error" role="alert">{failure === "database" ? t.errorDatabase : t.errorMissing}</p>}
      </div>
    </article>
  </li>;
}

export function AdminProductList({ products }: { products: Product[] }) {
  const { t } = useLanguage();
  if (!products.length) return <div className="catalog-empty"><p>{t.noAdminProducts}</p></div>;
  return <ul className="admin-products">{products.map((product) => <AdminProduct key={product.id} product={product} />)}</ul>;
}
