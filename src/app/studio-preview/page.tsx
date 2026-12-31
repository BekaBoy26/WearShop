import type { Metadata } from "next";
import { StoreEditorPreview } from "@/components/store-editor-preview";

export const metadata: Metadata = {
  title: "Просмотр черновиков",
  description: "Локальный просмотр форм товаров и контактов.",
};

export default function StudioPreviewPage() {
  return <main id="main-content">
    <h1>Просмотр черновиков</h1>
    <StoreEditorPreview />
  </main>;
}
