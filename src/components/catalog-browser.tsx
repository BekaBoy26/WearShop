"use client";

import { useState } from "react";
import type { Product } from "@/db/products";
import { filterCatalog } from "@/lib/catalog-filter";
import { ProductCard } from "./product-card";

const categories = { clothing: "Одежда", shoes: "Обувь", accessories: "Аксессуары" };
const genders = { men: "Мужское", women: "Женское", kids: "Детское" };

export function CatalogBrowser({ products }: { products: Product[] }) {
  const [category, setCategory] = useState("");
  const [gender, setGender] = useState("");
  const filtered = filterCatalog(products, category, gender);
  return <>
    <div className="catalog-filters">
      <label>Категория
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">Все категории</option>
          {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Пол
        <select value={gender} onChange={(event) => setGender(event.target.value)}>
          <option value="">Все группы</option>
          {Object.entries(genders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
    </div>
    <p className="catalog-count">Товаров в каталоге: {filtered.length}</p>
    <div className="product-grid">{filtered.map((product) => <ProductCard key={product.id} product={product} />)}</div>
  </>;
}
