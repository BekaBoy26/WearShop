"use client";

import Image from "next/image";
import { useState } from "react";
import { useLanguage } from "./language";

export function ProductGallery({ images, title }: { images: string[]; title: string }) {
  const [selected, setSelected] = useState(0);
  const { t } = useLanguage();
  // Пустая рамка держит сетку страницы, пока у товара нет фото.
  if (!images.length) return <div className="detail-image" />;
  return <div className="detail-gallery">
    <div className="detail-image">
      <Image src={images[selected]} alt={title} fill sizes="(max-width: 700px) 100vw, 50vw" unoptimized />
    </div>
    {images.length > 1 && <div className="gallery-thumbnails">
      {images.map((src, index) => <button type="button" key={`${src}-${index}`}
        aria-label={`${t.photo} ${index + 1}`} aria-pressed={selected === index}
        onClick={() => setSelected(index)}>
        <Image src={src} alt="" fill sizes="80px" unoptimized />
      </button>)}
    </div>}
  </div>;
}
