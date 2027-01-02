"use client";

import { useRef, useState } from "react";
import { emptyProductDraft, readProductForm, validateProduct, type ProductDraft, type ProductError } from "@/lib/product-input";
import { ProductEditor } from "./product-editor";
import { ProductPhotos } from "./product-photos";
import { emptyStoreSettings, StoreSettingsEditor, type StoreSettingsDraft } from "./store-settings-editor";

type DraftItem = { id: number; product: ProductDraft; photos: File[] };

export function StoreEditorPreview() {
  const [items, setItems] = useState<DraftItem[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [settings, setSettings] = useState<StoreSettingsDraft>(emptyStoreSettings);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<ProductError[]>([]);
  const nextId = useRef(1);
  const current = items.find((item) => item.id === editing);

  function resetEditor() {
    setEditing(null);
    setErrors([]);
    setPhotos([]);
    setRevision((value) => value + 1);
  }
  function saveProduct(data: FormData) {
    const product = readProductForm(data);
    const result = validateProduct(product);
    if ("errors" in result) {
      setErrors(result.errors);
      return;
    }
    product.sizes = result.values.sizes;
    if (editing === null) {
      const id = nextId.current++;
      setItems((list) => [...list, { id, product, photos }]);
    } else {
      setItems((list) => list.map((item) => item.id === editing ? { ...item, product, photos } : item));
    }
    resetEditor();
    setMessage("Черновик товара сохранён в этой вкладке.");
  }
  function edit(item: DraftItem) {
    setEditing(item.id);
    setErrors([]);
    setPhotos(item.photos);
    setRevision((value) => value + 1);
    setMessage("");
  }
  function remove(id: number) {
    setItems((list) => list.filter((item) => item.id !== id));
    if (editing === id) resetEditor();
    setMessage("Черновик удалён.");
  }

  return <div className="store-preview">
    <p>Черновики существуют только в этой вкладке и исчезнут при обновлении страницы.</p>
    <section>
      <h2>Черновики товаров</h2>
      {items.length === 0 ? <p>Товаров пока нет.</p> : <ul className="draft-list">
        {items.map((item) => <li key={item.id}>
          <span>{item.product.title} · {item.product.price} сом · фото {item.photos.length}</span>
          <button className="secondary-button" type="button" onClick={() => edit(item)}>Изменить</button>
          <button className="secondary-button" type="button" onClick={() => remove(item.id)}>Удалить</button>
        </li>)}
      </ul>}
    </section>
    <section>
      <h2>{current ? "Изменить товар" : "Новый товар"}</h2>
      <ProductPhotos files={photos} onChange={setPhotos} />
      <ProductEditor key={revision} initial={current?.product ?? emptyProductDraft} action={saveProduct} errors={errors} />
      {current && <button className="secondary-button" type="button" onClick={resetEditor}>Отмена</button>}
    </section>
    <section>
      <h2>Контакты магазина</h2>
      <StoreSettingsEditor initial={settings} onSave={(value) => {
        setSettings(value);
        setMessage("Контакты сохранены в этой вкладке.");
      }} />
    </section>
    <p role="status">{message}</p>
  </div>;
}
