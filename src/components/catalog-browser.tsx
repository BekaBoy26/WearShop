"use client";

import { useState } from "react";
import type { Product } from "@/db/products";
import { filterCatalog, sortCatalog, type CatalogSort } from "@/lib/catalog-filter";
import { ProductCard } from "./product-card";
import { useLanguage } from "./language";

export function CatalogBrowser({ products }: { products: Product[] }) {
  const { t } = useLanguage();
  const [category, setCategory] = useState("");
  const [gender, setGender] = useState("");
  const [search, setSearch] = useState("");
  const [label, setLabel] = useState("");
  const [size, setSize] = useState("");
  const [sort, setSort] = useState<CatalogSort>("default");
  const sizes = [...new Set(products.flatMap((product) => product.sizes))].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const filtered = sortCatalog(filterCatalog(products, { category, gender, search, label, size }), sort);
  function reset() {
    setCategory("");
    setGender("");
    setSearch("");
    setLabel("");
    setSize("");
    setSort("default");
  }
  return <>
    <div className="catalog-filters">
      <label>{t.search}
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.searchPlaceholder} />
      </label>
      <label>{t.category}
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">{t.allCategories}</option>
          {(["clothing", "shoes", "accessories"] as const).map((value) => <option key={value} value={value}>{t[value]}</option>)}
        </select>
      </label>
      <label>{t.gender}
        <select value={gender} onChange={(event) => setGender(event.target.value)}>
          <option value="">{t.allGroups}</option>
          {(["men", "women", "kids"] as const).map((value) => <option key={value} value={value}>{t[value]}</option>)}
        </select>
      </label>
      <label>{t.label}
        <select value={label} onChange={(event) => setLabel(event.target.value)}>
          <option value="">{t.allProducts}</option>
          <option value="new">{t.newLabel}</option>
          <option value="sale">{t.saleLabel}</option>
        </select>
      </label>
      <label>{t.sizes}
        <select value={size} onChange={(event) => setSize(event.target.value)}>
          <option value="">{t.allSizes}</option>
          {sizes.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <label>{t.sort}
        <select value={sort} onChange={(event) => setSort(event.target.value as CatalogSort)}>
          {(["default", "priceAsc", "priceDesc", "name"] as const).map((value) => <option key={value} value={value}>{t[value]}</option>)}
        </select>
      </label>
      <button className="secondary-button" type="button" onClick={reset}>{t.reset}</button>
    </div>
    <p className="catalog-count" aria-live="polite">{t.found}: {filtered.length}</p>
    {filtered.length ? <div className="product-grid">{filtered.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      : <div className="catalog-empty"><p>{products.length ? t.noMatch : t.noProducts}</p>
        {products.length > 0 && <button className="secondary-button" type="button" onClick={reset}>{t.reset}</button>}
      </div>}
  </>;
}
