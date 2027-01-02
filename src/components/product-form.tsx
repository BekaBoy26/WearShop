"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { createProductAction, updateProductAction, type ProductFailure, type ProductFormState } from "@/app/admin/products/actions";
import type { PhotoIssue } from "@/lib/photo";
import type { ProductDraft } from "@/lib/product-input";
import { useLanguage } from "./language";
import { sendPhoto } from "./photo-upload";
import { ProductEditor } from "./product-editor";
import { ProductPhotos } from "./product-photos";

const failures: Record<NonNullable<ProductFailure>, "errorDatabase" | "errorMissing"> = { database: "errorDatabase", missing: "errorMissing" };
const empty: ProductFormState = { errors: [], failure: null, draft: null };

// Без id создаёт товар, с id изменяет.
export function ProductForm({ id, initial }: { id?: number; initial?: ProductDraft }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [processing, setProcessing] = useState(false);
  const [sending, setSending] = useState(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Товар уже создан: фото отправляются по одному, затем переход.
  async function sendPhotos(productId: number) {
    let issue: PhotoIssue | null = null;
    for (const [index, file] of files.entries()) {
      setSending(index + 1);
      issue = (await sendPhoto(productId, file)) ?? issue;
    }
    // Владелец мог уйти на другую страницу, тогда не уводим его обратно.
    if (mounted.current) router.replace(issue ? `/admin/products/${productId}?photos=${issue}` : "/admin");
  }
  async function create(previous: ProductFormState, data: FormData) {
    // Повторная отправка после создания не заводит второй товар.
    if (previous.createdId) return previous;
    if (files.length) data.set("withPhotos", "1");
    const next = await createProductAction(previous, data);
    if (next.createdId) void sendPhotos(next.createdId);
    return next;
  }

  const [state, action, pending] = useActionState<ProductFormState, FormData>(
    id === undefined ? create : updateProductAction.bind(null, id), empty,
  );
  const created = state.createdId !== undefined;
  return <ProductEditor initial={state.draft ?? initial} action={action} errors={state.errors}
    failure={state.failure && failures[state.failure]} pending={pending || created} disabled={processing}
    submitLabel={id === undefined ? "createProduct" : "save"}>
    {id === undefined && <ProductPhotos files={files} onChange={setFiles} onBusyChange={setProcessing} />}
    {sending > 0 && <p role="status">{t.uploadingPhoto} {sending}/{files.length}…</p>}
  </ProductEditor>;
}
