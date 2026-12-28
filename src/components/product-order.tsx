"use client";

import { useState } from "react";
import type { Product } from "@/db/products";
import { whatsappOrderUrl } from "@/lib/whatsapp-order";
import { useLanguage } from "./language";

export function ProductOrder({ product, phone }: { product: Product; phone: string | null }) {
  const { language, t } = useLanguage();
  const [size, setSize] = useState("");
  const standardSizes = product.category === "clothing"
    ? product.gender === "kids" ? ["98", "104", "110", "116", "122", "128", "134", "140"] : ["XS", "S", "M", "L", "XL", "XXL"]
    : product.category === "shoes" ? Array.from({ length: 20 }, (_, index) => String(index + (product.gender === "kids" ? 24 : 35))) : [];
  const sizes = [...new Set([...standardSizes, ...product.sizes])];
  const hasPhone = Boolean(phone?.replace(/\D/g, ""));
  function order() {
    if (!phone || !product.sizes.includes(size)) return;
    const url = whatsappOrderUrl(phone, product.title, size, product.price, window.location.href, language);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  }
  return <div className="product-order">
    <fieldset>
      <legend>{t.chooseSize}</legend>
      <div className="size-options">{sizes.map((option) => {
        const available = product.sizes.includes(option);
        return <button type="button" key={option} disabled={!available} aria-pressed={size === option}
          className="size-option" onClick={() => setSize(option)}>{option}</button>;
      })}</div>
      {!product.sizes.length && <p>{t.noSizes}</p>}
    </fieldset>
    <button className="primary-link order-button" type="button" disabled={!size || !hasPhone} onClick={order}>{t.order}</button>
    {!hasPhone && <p className="sizes">{t.noPhone}</p>}
  </div>;
}
