"use client";

import { useActionState } from "react";
import { saveSettingsAction, type SettingsFormState } from "@/app/admin/settings/actions";
import type { SettingsDraft, SettingsField } from "@/lib/settings-input";
import type { TranslationKey } from "@/lib/translations";
import { useLanguage } from "./language";

const empty: SettingsFormState = { errors: [], failure: false, saved: false, draft: null };

type Field = { name: SettingsField; label?: string; type: "tel" | "text"; hint: TranslationKey; error: TranslationKey };

// type="url" не подходит: браузер не даст отправить @имя.
const fields: Field[] = [
  { name: "whatsapp", label: "WhatsApp", type: "tel", hint: "whatsappHint", error: "errorWhatsapp" },
  { name: "instagram", label: "Instagram", type: "text", hint: "instagramHint", error: "errorInstagram" },
  { name: "telegram", label: "Telegram", type: "text", hint: "telegramHint", error: "errorTelegram" },
  { name: "mapUrl", type: "text", hint: "mapHint", error: "errorMapUrl" },
];

export function StoreSettingsEditor({ initial }: { initial: SettingsDraft }) {
  const { t } = useLanguage();
  const [state, action, pending] = useActionState(saveSettingsAction, empty);
  const values = state.draft ?? initial;
  return <form className="editor-form" action={action}>
    {fields.map(({ name, label, type, hint, error }) => {
      const id = `settings-${name}`;
      const invalid = state.errors.includes(name);
      return <div className="settings-field" key={name}>
        <label htmlFor={id}>{label ?? t.mapUrlField}</label>
        <input id={id} name={name} type={type} defaultValue={values[name]} autoCapitalize="none" spellCheck={false}
          aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-hint ${id}-error` : `${id}-hint`} />
        <p className="field-hint" id={`${id}-hint`}>{t[hint]}</p>
        {invalid && <p className="form-error" id={`${id}-error`}>{t[error]}</p>}
      </div>;
    })}
    {(state.errors.length > 0 || state.failure) && <p className="form-error" role="alert">
      {state.failure ? t.errorDatabase : t.errorSettings}
    </p>}
    {state.saved && !pending && <p className="form-success" role="status">{t.settingsSaved}</p>}
    <button className="primary-link order-button" type="submit" disabled={pending}>{pending ? t.saving : t.save}</button>
  </form>;
}
