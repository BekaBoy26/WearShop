"use client";

import { useActionState } from "react";
import { createProductAction, updateProductAction, type ProductFailure, type ProductFormState } from "@/app/admin/products/actions";
import type { ProductDraft } from "@/lib/product-input";
import { ProductEditor } from "./product-editor";

const failures: Record<NonNullable<ProductFailure>, "errorDatabase" | "errorMissing"> = { database: "errorDatabase", missing: "errorMissing" };

// Без id создаёт товар, с id изменяет.
export function ProductForm({ id, initial }: { id?: number; initial?: ProductDraft }) {
  const [state, action, pending] = useActionState<ProductFormState, FormData>(
    id === undefined ? createProductAction : updateProductAction.bind(null, id),
    { errors: [], failure: null, draft: null },
  );
  return <ProductEditor initial={state.draft ?? initial} action={action} errors={state.errors}
    failure={state.failure && failures[state.failure]} pending={pending} submitLabel={id === undefined ? "createProduct" : "save"} />;
}
