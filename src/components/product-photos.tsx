"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { maxPhotoBytes, maxProductPhotos } from "@/lib/photo";
import { useLanguage } from "./language";

export async function compressProductPhoto(file: File): Promise<File> {
  // Поворот из EXIF, как на снимках с телефона, переносится в сами пиксели.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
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
        if (blob.size <= maxPhotoBytes) {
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
  const { t } = useLanguage();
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
    <span>{Math.ceil(file.size / 1024)} {t.kilobytes}</span>
    <button type="button" className="secondary-button" onClick={onRemove}>{t.remove}</button>
  </li>;
}

// Выбор и сжатие фото до отправки нового товара.
export function ProductPhotos({ files, onChange, onBusyChange }: {
  files: File[];
  onChange: Dispatch<SetStateAction<File[]>>;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [unreadable, setUnreadable] = useState<string[]>([]);
  const [overLimit, setOverLimit] = useState(false);
  async function add(selected: FileList | null) {
    // Копия нужна сразу: поле очищается, пока идёт сжатие.
    const chosen = Array.from(selected ?? []);
    if (!chosen.length) return;
    const room = maxProductPhotos - files.length;
    setOverLimit(chosen.length > room);
    setUnreadable([]);
    setBusy(true);
    onBusyChange?.(true);
    for (const file of chosen.slice(0, room)) {
      try {
        const photo = await compressProductPhoto(file);
        onChange((current) => [...current, photo]);
      } catch {
        setUnreadable((names) => [...names, file.name]);
      }
    }
    setBusy(false);
    onBusyChange?.(false);
  }
  return <fieldset className="photo-editor">
    <legend>{t.photos}</legend>
    <p className="photo-hint">{t.photoHint}</p>
    <label className="secondary-button file-button">{t.choosePhotos}<input type="file" title="" accept="image/*" multiple disabled={busy}
      onChange={(event) => { void add(event.target.files); event.target.value = ""; }} /></label>
    {busy && <p role="status">{t.processingPhotos}</p>}
    {(unreadable.length > 0 || overLimit) && <div className="form-error" role="alert">
      {unreadable.map((name, index) => <p key={index}>{name}: {t.errorPhotoUnreadable}</p>)}
      {overLimit && <p>{t.errorPhotoLimit}</p>}
    </div>}
    <ul>{files.map((file, index) => <PhotoPreview key={index} file={file}
      onRemove={() => onChange((current) => current.filter((_, i) => i !== index))} />)}</ul>
  </fieldset>;
}
