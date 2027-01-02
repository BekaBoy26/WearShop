"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { deletePhotoAction, setCoverPhotoAction } from "@/app/admin/products/photo-actions";
import { maxProductPhotos, photoErrorKeys, type PhotoFailure, type PhotoIssue } from "@/lib/photo";
import { useLanguage } from "./language";
import { sendPhoto } from "./photo-upload";
import { compressProductPhoto } from "./product-photos";

type SavedPhoto = { id: number; url: string };

function Photo({ photo, number }: { photo: SavedPhoto; number: number }) {
  const { t } = useLanguage();
  const [confirming, setConfirming] = useState(false);
  const [coverFailure, makeCover, covering] = useActionState<PhotoFailure | null>(setCoverPhotoAction.bind(null, photo.id), null);
  const [removeFailure, remove, removing] = useActionState<PhotoFailure | null>(deletePhotoAction.bind(null, photo.id), null);
  const failure = coverFailure ?? removeFailure;

  return <li className="photo-item">
    <div className="photo-thumb">
      <Image src={photo.url} alt={`${t.photo} ${number}`} fill sizes="(max-width: 600px) 45vw, 200px" />
      {number === 1 && <span>{t.coverPhoto}</span>}
    </div>
    {confirming ? <>
      <p role="alert">{t.removePhotoQuestion}</p>
      <form action={remove}><button className="secondary-button danger-button" type="submit" disabled={removing}>{t.removeConfirm}</button></form>
      <button className="secondary-button" type="button" autoFocus onClick={() => setConfirming(false)}>{t.cancel}</button>
    </> : <>
      {number > 1 && <form action={makeCover}><button className="secondary-button" type="submit" disabled={covering}>{t.makeCover}</button></form>}
      <button className="secondary-button danger-button" type="button" onClick={() => setConfirming(true)}>{t.remove}</button>
    </>}
    {failure && <p className="form-error" role="alert">{t[photoErrorKeys[failure]]}</p>}
  </li>;
}

export function PhotoManager({ productId, photos }: { productId: number; photos: SavedPhoto[] }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [progress, setProgress] = useState("");
  const [errors, setErrors] = useState<{ name: string; issue: PhotoIssue }[]>([]);
  const full = photos.length >= maxProductPhotos;

  // Файлы идут по очереди, ошибка одного не останавливает остальные.
  async function upload(selected: FileList | null) {
    const files = Array.from(selected ?? []);
    if (!files.length) return;
    setErrors([]);
    let failed = false;
    for (const [index, file] of files.entries()) {
      setProgress(`${index + 1}/${files.length}`);
      const photo = await compressProductPhoto(file).catch(() => null);
      const issue = photo ? await sendPhoto(productId, photo) : "unreadable";
      if (issue) {
        failed = true;
        setErrors((list) => [...list, { name: file.name, issue }]);
      }
    }
    setProgress("");
    // Убирает из адреса и со страницы сообщение о прошлой неудаче.
    const path = `/admin/products/${productId}`;
    // Только на этой же странице: владелец мог уйти, пока шла загрузка.
    if (!failed && window.location.pathname === path && window.location.search) router.replace(path, { scroll: false });
  }

  return <section className="photo-manager" aria-labelledby="photos-title">
    <h2 id="photos-title">{t.photos}</h2>
    <p className="photo-hint">{t.photoHint}</p>
    {photos.length ? <ul className="photo-list">{photos.map((photo, index) => <Photo key={photo.id} photo={photo} number={index + 1} />)}</ul>
      : <p>{t.noPhotos}</p>}
    <label className="secondary-button file-button">{t.choosePhotos}<input type="file" title="" accept="image/*" multiple disabled={Boolean(progress) || full}
      onChange={(event) => { void upload(event.target.files); event.target.value = ""; }} /></label>
    {full && <p>{t.errorPhotoLimit}</p>}
    {progress && <p role="status">{t.uploadingPhoto} {progress}…</p>}
    {errors.length > 0 && <div className="form-error" role="alert">
      {errors.map((error, index) => <p key={index}>{error.name}: {t[photoErrorKeys[error.issue]]}</p>)}
    </div>}
  </section>;
}
