// Сквозные проверки на локальном стенде. Перед запуском: npm run build.
// Новые сценарии: файл в scripts/e2e/ с массивом Scenario[] и строка в списке ниже.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { chromium, type Browser } from "playwright-core";
import { startLocalDb } from "./local-db";
import { startLocalBlob } from "./local-blob";
import { acceptanceScenarios } from "./e2e/acceptance";
import { startApp, type App } from "./e2e/app";
import { authScenarios } from "./e2e/auth";
import { photoScenarios } from "./e2e/photos";
import { productScenarios } from "./e2e/products";
import { settingsScenarios } from "./e2e/settings";
import type { Scenario } from "./e2e/context";

const scenarios: Scenario[] = [...authScenarios, ...productScenarios, ...photoScenarios, ...settingsScenarios, ...acceptanceScenarios];

assert.ok(existsSync(".next/BUILD_ID"), "Сначала выполните npm run build");

const stand = await startLocalDb();
const blob = await startLocalBlob();
const secret = randomBytes(32).toString("base64url");
const env = {
  DATABASE_URL: stand.databaseUrl,
  DATABASE_URL_UNPOOLED: stand.databaseUrl,
  NEON_HTTP_ENDPOINT: stand.endpoint,
  SESSION_SECRET: secret,
  // Только подделка: настоящие доступы из окружения и .env.local перекрыты.
  VERCEL_BLOB_API_URL: blob.endpoint,
  BLOB_READ_WRITE_TOKEN: blob.token,
  BLOB_STORE_ID: "",
  VERCEL_OIDC_TOKEN: "",
  VERCEL_URL: "",
  VERCEL_PROJECT_PRODUCTION_URL: "",
};
let app: App | undefined;
let browser: Browser | undefined;
let failed = 0;

try {
  app = await startApp(env);
  // Прежде чем что-то менять, убеждаемся, что приложение работает со стендом.
  assert.equal((await fetch(`${app.url}/catalog`)).status, 200);
  assert.ok(stand.requests() > 0, "Приложение не обращается к локальному стенду");

  browser = await chromium.launch({ channel: "msedge", headless: true });
  for (const scenario of scenarios) {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: "ru-RU" });
    context.setDefaultTimeout(15_000);
    const pageErrors: Error[] = [];
    context.on("weberror", (event) => pageErrors.push(event.error()));
    try {
      await scenario.run({
        app, stand, blob, secret, browser: context, page: await context.newPage(),
        startApp: (overrides) => startApp({ ...env, ...overrides }),
      });
      assert.deepEqual(pageErrors, [], "Ошибки JavaScript на странице");
      console.log(`ok   ${scenario.name}`);
    } catch (error) {
      failed++;
      console.error(`FAIL ${scenario.name}\n`, error);
    } finally {
      await context.close();
    }
  }
  assert.ok(!app.logs().includes(stand.admin.password), "Пароль попал в лог сервера");
  assert.ok(!app.logs().includes(blob.token), "Токен хранилища попал в лог сервера");
  if (failed) console.error(app.logs());
} finally {
  await browser?.close();
  app?.stop();
  await stand.close();
  await blob.close();
}

console.log(`Сквозные проверки: ${scenarios.length - failed} из ${scenarios.length}`);
if (failed) process.exitCode = 1;
