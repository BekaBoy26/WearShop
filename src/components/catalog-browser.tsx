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
  const [search, setSearch] = useState("");
  const [label, setLabel] = useState("");
  const filtered = filterCatalog(products, { category, gender, search, label });
  function reset() {
    setCategory("");
    setGender("");
    setSearch("");
    setLabel("");
  }
  return <>
    <div className="catalog-filters">
      <label>Поиск по названию
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Название товара" />
      </label>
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
      <label>Метка
        <select value={label} onChange={(event) => setLabel(event.target.value)}>
          <option value="">Все товары</option>
          <option value="new">Новинка</option>
          <option value="sale">Скидка</option>
        </select>
      </label>
      <button className="secondary-button" type="button" onClick={reset}>Сбросить фильтры</button>
    </div>
    <p className="catalog-count" aria-live="polite">Найдено товаров: {filtered.length}</p>
    {filtered.length ? <div className="product-grid">{filtered.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      : <div className="catalog-empty"><p>{products.length ? "По вашим условиям ничего не найдено." : "В каталоге пока нет товаров."}</p>
        {products.length > 0 && <button className="secondary-button" type="button" onClick={reset}>Сбросить фильтры</button>}
      </div>}
  </>;
}
