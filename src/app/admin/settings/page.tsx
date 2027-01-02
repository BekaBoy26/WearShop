import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Text } from "@/components/language";

export const metadata: Metadata = { title: "Настройки" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  return <>
    <h1><Text id="adminSettings" /></h1>
    <p><Text id="adminSettingsSoon" /></p>
  </>;
}
