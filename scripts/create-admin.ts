import "./load-env";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { getDb } from "../src/db";
import { checkAdminCredentials, upsertAdmin } from "../src/db/admins";

// Пароль спрашиваем в терминале и не показываем, чтобы не хранить его в файлах.
function askHidden(question: string): Promise<string> {
  const muted = new Writable({ write: (_chunk, _encoding, done) => done() });
  const input = createInterface({ input: process.stdin, output: muted, terminal: true });
  process.stdout.write(question);
  return new Promise((resolve) => {
    input.question("", (answer) => {
      input.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

const email = process.env.ADMIN_EMAIL ?? "";

try {
  let password = process.env.ADMIN_PASSWORD ?? "";
  if (!password && process.stdin.isTTY) {
    password = await askHidden("Придумайте пароль (от 12 символов): ");
    if (password !== (await askHidden("Повторите пароль: "))) throw new Error("Пароли не совпали");
  }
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
