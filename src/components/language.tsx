"use client";

import { useEffect, useSyncExternalStore } from "react";
import { translations, type Language, type TranslationKey } from "@/lib/translations";

const key = "wearshop-language";
// Если localStorage недоступен (приватный режим), выбор живёт в памяти вкладки.
let unsaved: Language | null = null;
function snapshot(): Language {
  if (unsaved) return unsaved;
  try { return localStorage.getItem(key) === "ky" ? "ky" : "ru"; } catch { return "ru"; }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("wearshop-language", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("wearshop-language", callback);
  };
}
export function useLanguage() {
  const language = useSyncExternalStore(subscribe, snapshot, () => "ru" as const);
  return { language, t: translations[language] };
}
export function Text({ id }: { id: TranslationKey }) {
  return useLanguage().t[id];
}
export function LanguageSwitcher() {
  const { language, t } = useLanguage();
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  function change(value: Language) {
    try { localStorage.setItem(key, value); unsaved = null; } catch { unsaved = value; }
    document.documentElement.lang = value;
    window.dispatchEvent(new Event("wearshop-language"));
  }
  return <select className="language-switcher" aria-label={t.language} value={language}
    onChange={(event) => change(event.target.value as Language)}>
    <option value="ru">Русский</option><option value="ky">Кыргызча</option>
  </select>;
}
