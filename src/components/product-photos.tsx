"use client";

import { useEffect, useRef, useState } from "react";

export async function compressProductPhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Не удалось обработать фото.");
    let scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [.9, .8, .7, .6, .5]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (!blob) throw new Error("Не удалось обработать фото.");
        if (blob.size <= 300 * 1024) {
          return new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
        }
      }
      scale *= .75;
    }
    throw new Error("Не удалось уменьшить фото до 300 КБ.");
  } finally {
    bitmap.close();
  }
}

function PhotoPreview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current;
    if (!element) return;
    const objectUrl = URL.createObjectURL(file);
    element.src = objectUrl;
    return () => { element.removeAttribute("src"); URL.revokeObjectURL(objectUrl); };
  }, [file]);
  return <li className="photo-preview">
    {/* Local files use browser object URLs. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img ref={image} alt={file.name} />
    <span>{Math.ceil(file.size / 1024)} КБ</span>
    <button type="button" className="secondary-button" onClick={onRemove}>Удалить</button>
  </li>;
}

export function ProductPhotos({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function add(selected: FileList | null) {
    if (!selected?.length) return;
    setBusy(true);
    setError("");
    try {
      const photos = await Promise.all(Array.from(selected, compressProductPhoto));
      onChange([...files, ...photos]);
    } catch {
      setError("Не удалось обработать фото. Проверьте формат и попробуйте снова.");
    } finally {
      setBusy(false);
    }
  }
  return <fieldset className="photo-editor">
    <legend>Фотографии</legend>
    <label>Выбрать фото<input type="file" accept="image/*" multiple disabled={busy}
      onChange={(event) => { void add(event.target.files); event.target.value = ""; }} /></label>
    {busy && <p role="status">Обработка фото…</p>}
    {error && <p role="alert">{error}</p>}
    <ul>{files.map((file, index) => <PhotoPreview key={index} file={file}
      onRemove={() => onChange(files.filter((_, i) => i !== index))} />)}</ul>
  </fieldset>;
}
