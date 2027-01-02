import assert from "node:assert/strict";
import type { BrowserContext, Page } from "playwright-core";
import type { LocalBlob } from "../local-blob";
import type { LocalDb } from "../local-db";
import type { App } from "./app";

export type Context = {
  app: App;
  stand: LocalDb;
  blob: LocalBlob;
  secret: string;
  // Новый контекст браузера на каждый сценарий: свои cookie и localStorage.
  browser: BrowserContext;
  page: Page;
  // Ещё один экземпляр приложения с другими переменными окружения.
  startApp: (env: Record<string, string>) => Promise<App>;
};

export type Scenario = { name: string; run: (context: Context) => Promise<void> };

export async function submitLogin(page: Page, email: string, password: string) {
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('.login-card button[type="submit"]').click();
}

export async function signIn({ app, stand, page }: Context, { email, password } = stand.admin) {
  await page.goto(`${app.url}/login`);
  await submitLogin(page, email, password);
  await page.waitForURL(`${app.url}/admin`);
}

export async function expectPath(page: Page, path: string) {
  assert.equal(new URL(page.url()).pathname, path);
}

export async function expectNoOverflow(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(extra, 0, `Горизонтальная прокрутка на ${page.url()}`);
}

// Снимки для ручного просмотра: только если задана папка.
export async function screenshot(page: Page, name: string) {
  const folder = process.env.E2E_SCREENSHOTS;
  if (folder) await page.screenshot({ path: `${folder}/${name}.png`, fullPage: true });
}
