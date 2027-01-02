"use client";

import { useSearchParams } from "next/navigation";
import type { Product } from "@/db/products";
import { filterCatalog, sortCatalog, type CatalogSort } from "@/lib/catalog-filter";
import { sizeLabel } from "@/lib/sizes";
import { ProductCard } from "./product-card";
import { useLanguage } from "./language";

export function CatalogBrowser({ products }: { products: Product[] }) {
  const { t } = useLanguage();
  const params = useSearchParams();
  const category = params.get("category") ?? "";
  const gender = params.get("gender") ?? "";
  const search = params.get("search") ?? "";
  const label = params.get("label") ?? "";
  const size = params.get("size") ?? "";
  const rawSort = params.get("sort");
  const sort: CatalogSort = rawSort === "priceAsc" || rawSort === "priceDesc" || rawSort === "name" ? rawSort : "default";
  function update(key: string, value: string) {
    const url = new URL(window.location.href);
    if (value && !(key === "sort" && value === "default")) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history.replaceState(null, "", url);
  }
  const sizes = [...new Set(products.flatMap((product) => product.sizes))].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const filtered = sortCatalog(filterCatalog(products, { category, gender, search, label, size }), sort);
  function reset() {
    const url = new URL(window.location.href);
    for (const key of ["category", "gender", "search", "label", "size", "sort"]) url.searchParams.delete(key);
    window.history.replaceState(null, "", url);
  }
  return <>
    <div className="catalog-filters">
      <label>{t.search}
        <input type="search" value={search} onChange={(event) => update("search", event.target.value)} placeholder={t.searchPlaceholder} />
      </label>
      <label>{t.category}
        <select value={category} onChange={(event) => update("category", event.target.value)}>
          <option value="">{t.allCategories}</option>
          {(["clothing", "shoes", "accessories"] as const).map((value) => <option key={value} value={value}>{t[value]}</option>)}
        </select>
      </label>
      <label>{t.gender}
        <select value={gender} onChange={(event) => update("gender", event.target.value)}>
          <option value="">{t.allGroups}</option>
          {(["men", "women", "kids"] as const).map((value) => <option key={value} value={value}>{t[value]}</option>)}
        </select>
      </label>
      <label>{t.label}
        <select value={label} onChange={(event) => update("label", event.target.value)}>
          <option value="">{t.allProducts}</option>
          <option value="new">{t.newLabel}</option>
          <option value="sale">{t.saleLabel}</option>
        </select>
      </label>
      <label>{t.sizes}
        <select value={size} onChange={(event) => update("size", event.target.value)}>
          <option value="">{t.allSizes}</option>
          {sizes.map((value) => <option key={value} value={value}>{sizeLabel(value, t)}</option>)}
        </select>
      </label>
      <label>{t.sort}
        <select value={sort} onChange={(event) => update("sort", event.target.value)}>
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
