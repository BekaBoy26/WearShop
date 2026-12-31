"use client";

import { useSyncExternalStore } from "react";
import { useLanguage } from "./language";

const storageKey = "wearshop-favorites";
function read() {
  try { return localStorage.getItem(storageKey) ?? "[]"; } catch { return "[]"; }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(storageKey, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(storageKey, callback);
  };
}
function parse(value: string): string[] {
  try {
    const data: unknown = JSON.parse(value);
    return Array.isArray(data) ? data.filter((item): item is string => typeof item === "string") : [];
  } catch { return []; }
}
export function useFavorites() {
  const value = useSyncExternalStore(subscribe, read, () => "[]");
  const slugs = parse(value);
  function toggle(slug: string) {
    const current = parse(read());
    const next = current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      window.dispatchEvent(new Event(storageKey));
    } catch { /* Storage may be unavailable in private browsing. */ }
  }
  return { slugs, toggle };
}

export function FavoriteButton({ slug }: { slug: string }) {
  const { slugs, toggle } = useFavorites();
  const { t } = useLanguage();
  const active = slugs.includes(slug);
  return <button type="button" className="favorite-button" aria-pressed={active}
    aria-label={active ? t.removeFavorite : t.addFavorite} onClick={() => toggle(slug)}>
    <span aria-hidden="true">{active ? "♥" : "♡"}</span>
  </button>;
}

