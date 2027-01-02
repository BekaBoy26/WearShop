"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { saveSettings } from "@/db/settings";
import { logDatabaseError, requireAdmin } from "@/lib/auth";
import { readSettingsForm, toSettingsDraft, validateSettings, type SettingsDraft, type SettingsField } from "@/lib/settings-input";

export type SettingsFormState = { errors: SettingsField[]; failure: boolean; saved: boolean; draft: SettingsDraft | null };

// Действие доступно прямым POST, поэтому начинается с requireAdmin и не верит аргументам.
export async function saveSettingsAction(_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  await requireAdmin();
  const draft = readSettingsForm(formData);
  const result = validateSettings(draft);
  if ("errors" in result) return { errors: result.errors, failure: false, saved: false, draft };
  try {
    await saveSettings(getDb(), result.values);
  } catch (error) {
    logDatabaseError(error);
    return { errors: [], failure: true, saved: false, draft };
  }
  revalidatePath("/", "layout");
  // В форме остаётся то, что записано: номер и ссылки в полном виде.
  return { errors: [], failure: false, saved: true, draft: toSettingsDraft(result.values) };
}
