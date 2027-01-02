"use client";

import { startTransition, useState, type FormEvent, type ReactNode } from "react";
import { categories, emptyProductDraft, genders, productLimits, type ProductDraft, type ProductError } from "@/lib/product-input";
import { standardSizes } from "@/lib/sizes";
import type { TranslationKey } from "@/lib/translations";
import { useLanguage } from "./language";

const errorKeys: Record<ProductError, TranslationKey> = {
  title: "errorTitle", description: "errorDescription", price: "errorPrice", oldPrice: "errorOldPrice",
  category: "errorCategory", gender: "errorGender", sizes: "errorSizes",
};

export function ProductEditor({ initial = emptyProductDraft, action, errors = [], failure, pending = false, submitLabel = "save", disabled = false, children }: {
  initial?: ProductDraft;
  action: (data: FormData) => void;
  errors?: ProductError[];
  failure?: TranslationKey | null;
  pending?: boolean;
  submitLabel?: TranslationKey;
  disabled?: boolean;
  // Дополнительные поля перед кнопкой отправки.
  children?: ReactNode;
}) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState(initial);
  // Стандартные размеры выбираются кнопками, остальные пишутся в поле.
  const [selected, setSelected] = useState(() => initial.sizes.filter((size) => standardSizes(initial.category, initial.gender).includes(size)));
  const [custom, setCustom] = useState(() => initial.sizes.filter((size) => size && !standardSizes(initial.category, initial.gender).includes(size)).join(", "));
  // Выбранные кнопки остаются на виду и после смены категории, чтобы не сохранить скрытое.
  const options = [...new Set([...standardSizes(draft.category, draft.gender), ...selected])];

  function update<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }
  function toggle(size: string) {
    setSelected((list) => list.includes(size) ? list.filter((item) => item !== size) : [...list, size]);
  }
  // Отправка своими руками: иначе React очищает форму после действия и ввод теряется.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  const invalid = (field: ProductError) => errors.includes(field) || undefined;

  return <form className="editor-form" action={action} onSubmit={submit}>
    <label>{t.productTitle}<input name="title" required maxLength={productLimits.title} aria-invalid={invalid("title")}
      value={draft.title} onChange={(e) => update("title", e.target.value)} /></label>
    <label>{t.productDescription}<textarea name="description" required rows={4} maxLength={productLimits.description} aria-invalid={invalid("description")}
      value={draft.description} onChange={(e) => update("description", e.target.value)} /></label>
    <div className="editor-columns">
      <label>{t.priceField}<input name="price" type="number" inputMode="numeric" min="1" max={productLimits.price} step="1" required aria-invalid={invalid("price")}
        value={draft.price} onChange={(e) => update("price", e.target.value)} /></label>
      <label>{t.oldPriceField}<input name="oldPrice" type="number" inputMode="numeric" min="1" max={productLimits.price} step="1" aria-invalid={invalid("oldPrice")}
        value={draft.oldPrice} onChange={(e) => update("oldPrice", e.target.value)} /></label>
      <label>{t.category}<select name="category" aria-invalid={invalid("category")} value={draft.category} onChange={(e) => update("category", e.target.value)}>
        {categories.map((value) => <option key={value} value={value}>{t[value]}</option>)}
      </select></label>
      <label>{t.forWhom}<select name="gender" aria-invalid={invalid("gender")} value={draft.gender} onChange={(e) => update("gender", e.target.value)}>
        {genders.map((value) => <option key={value} value={value}>{t[value]}</option>)}
      </select></label>
    </div>
    <fieldset className="size-field">
      <legend>{t.sizesInStock}</legend>
      {options.length > 0 && <div className="size-options">{options.map((size) => <button type="button" key={size} className="size-option"
        aria-pressed={selected.includes(size)} onClick={() => toggle(size)}>{size}</button>)}</div>}
      {options.filter((size) => selected.includes(size)).map((size) => <input key={size} type="hidden" name="sizes" value={size} />)}
      <label>{t.customSizes}<input name="customSizes" aria-invalid={invalid("sizes")} value={custom} onChange={(e) => setCustom(e.target.value)} /></label>
    </fieldset>
    <label className="editor-check"><input name="isNew" type="checkbox" checked={draft.isNew} onChange={(e) => update("isNew", e.target.checked)} />{t.newLabel}</label>
    <label className="editor-check"><input name="isHidden" type="checkbox" checked={draft.isHidden} onChange={(e) => update("isHidden", e.target.checked)} />{t.hideProduct}</label>
    {children}
    {(errors.length > 0 || failure) && <div className="form-error" role="alert">
      {errors.map((error) => <p key={error}>{t[errorKeys[error]]}</p>)}
      {failure && <p>{t[failure]}</p>}
    </div>}
    <button className="primary-link order-button" type="submit" disabled={pending || disabled}>{pending ? t.saving : t[submitLabel]}</button>
  </form>;
}
