"use client";

import { useState, type FormEvent } from "react";

export type StoreSettingsDraft = {
  whatsapp: string;
  instagram: string;
  telegram: string;
  mapUrl: string;
};

export const emptyStoreSettings: StoreSettingsDraft = {
  whatsapp: "", instagram: "", telegram: "", mapUrl: "",
};

export function StoreSettingsEditor({ initial = emptyStoreSettings, onSave }: {
  initial?: StoreSettingsDraft;
  onSave: (settings: StoreSettingsDraft) => void;
}) {
  const [settings, setSettings] = useState(initial);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({
      whatsapp: settings.whatsapp.trim(),
      instagram: settings.instagram.trim(),
      telegram: settings.telegram.trim(),
      mapUrl: settings.mapUrl.trim(),
    });
  }
  return <form className="editor-form" onSubmit={submit}>
    <label>WhatsApp<input type="tel" value={settings.whatsapp} placeholder="+996"
      onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })} /></label>
    <label>Instagram<input type="url" value={settings.instagram} placeholder="https://"
      onChange={(e) => setSettings({ ...settings, instagram: e.target.value })} /></label>
    <label>Telegram<input type="url" value={settings.telegram} placeholder="https://"
      onChange={(e) => setSettings({ ...settings, telegram: e.target.value })} /></label>
    <label>Ссылка на карту<input type="url" value={settings.mapUrl} placeholder="https://"
      onChange={(e) => setSettings({ ...settings, mapUrl: e.target.value })} /></label>
    <button className="primary-link order-button" type="submit">Сохранить черновик</button>
  </form>;
}
