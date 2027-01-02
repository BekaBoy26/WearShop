import "./load-env";
import { getDb } from "../src/db";
import { checkAdminCredentials, upsertAdmin } from "../src/db/admins";

const email = process.env.ADMIN_EMAIL ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";

try {
  checkAdminCredentials(email, password);
  const db = getDb();
  try {
    await upsertAdmin(db, email, password);
  } catch (error) {
    // Сообщение drizzle содержит хэш в параметрах запроса, поэтому выводим только причину.
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : "неизвестная ошибка";
    throw new Error(`Не удалось записать админа в базу: ${cause}`);
  }
  console.log("Админ сохранён");
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
