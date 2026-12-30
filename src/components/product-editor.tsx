"use client";

import { useState, type FormEvent } from "react";

export type ProductDraft = {
  title: string;
  description: string;
  price: string;
  oldPrice: string;
  category: "clothing" | "shoes" | "accessories";
  gender: "men" | "women" | "kids";
  sizes: string;
  isNew: boolean;
  isHidden: boolean;
};

export const emptyProductDraft: ProductDraft = {
  title: "", description: "", price: "", oldPrice: "",
  category: "clothing", gender: "women", sizes: "", isNew: false, isHidden: false,
};

export function ProductEditor({ initial = emptyProductDraft, onSave }: {
  initial?: ProductDraft;
  onSave: (draft: ProductDraft) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  function update<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim() || !draft.description.trim()) {
      setError("Заполните название и описание.");
      return;
    }
    if (draft.oldPrice && Number(draft.oldPrice) <= Number(draft.price)) {
      setError("Старая цена должна быть выше текущей.");
      return;
    }
    setError("");
    onSave({ ...draft, title: draft.title.trim(), description: draft.description.trim() });
  }
  return <form className="editor-form" onSubmit={submit}>
    <label>Название<input required value={draft.title} onChange={(e) => update("title", e.target.value)} /></label>
    <label>Описание<textarea required rows={4} value={draft.description} onChange={(e) => update("description", e.target.value)} /></label>
    <div className="editor-columns">
      <label>Цена, сом<input type="number" min="1" step="1" required value={draft.price} onChange={(e) => update("price", e.target.value)} /></label>
      <label>Старая цена, сом<input type="number" min="1" step="1" value={draft.oldPrice} onChange={(e) => update("oldPrice", e.target.value)} /></label>
      <label>Категория<select value={draft.category} onChange={(e) => update("category", e.target.value as ProductDraft["category"])}>
        <option value="clothing">Одежда</option><option value="shoes">Обувь</option><option value="accessories">Аксессуары</option>
      </select></label>
      <label>Для кого<select value={draft.gender} onChange={(e) => update("gender", e.target.value as ProductDraft["gender"])}>
        <option value="men">Мужское</option><option value="women">Женское</option><option value="kids">Детское</option>
      </select></label>
    </div>
    <label>Размеры через запятую<input value={draft.sizes} onChange={(e) => update("sizes", e.target.value)} /></label>
    <label className="editor-check"><input type="checkbox" checked={draft.isNew} onChange={(e) => update("isNew", e.target.checked)} />Новинка</label>
    <label className="editor-check"><input type="checkbox" checked={draft.isHidden} onChange={(e) => update("isHidden", e.target.checked)} />Скрыть товар</label>
    {error && <p role="alert">{error}</p>}
    <button className="primary-link order-button" type="submit">Сохранить черновик</button>
  </form>;
}
