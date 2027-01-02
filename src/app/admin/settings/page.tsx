import type { Metadata } from "next";
import { getDb } from "@/db";
import { readSettings } from "@/db/settings";
import { logDatabaseError, requireAdmin } from "@/lib/auth";
import { toSettingsDraft } from "@/lib/settings-input";
import { StoreSettingsEditor } from "@/components/store-settings-editor";
import { Text } from "@/components/language";

export const metadata: Metadata = { title: "Настройки", description: "Контакты магазина: WhatsApp, соцсети и карта." };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const store = await readSettings(getDb()).catch((error) => { logDatabaseError(error); return undefined; });
  return <>
    <h1><Text id="adminSettings" /></h1>
    <p><Text id="settingsIntro" /></p>
    {store === undefined
      ? <p className="form-error" role="alert"><Text id="errorLoad" /></p>
      : <StoreSettingsEditor initial={toSettingsDraft(store)} />}
  </>;
}
