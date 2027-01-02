import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import type { Page } from "playwright-core";
import { readSettings, saveSettings } from "../../src/db/settings";
import * as schema from "../../src/db/schema";
import { formatPrice } from "../../src/lib/price";
import { settingsFields, type SettingsValues } from "../../src/lib/settings-input";
import { expectNoOverflow, screenshot, signIn, type Context, type Scenario } from "./context";
import { addProduct, capture, expectGuarded, field } from "./products";

const none: SettingsValues = { whatsapp: null, instagram: null, telegram: null, mapUrl: null };
const filled: SettingsValues = {
  whatsapp: "+996700111222", instagram: "https://instagram.com/old_shop",
  telegram: "https://t.me/old_shop", mapUrl: "https://go.2gis.com/old",
};

const stored = async ({ stand }: Context) => {
  const row = await readSettings(stand.db);
  return row && { whatsapp: row.whatsapp, instagram: row.instagram, telegram: row.telegram, mapUrl: row.mapUrl };
};
const submit = (page: Page) => page.locator('.editor-form button[type="submit"]').click();
const contact = (page: Page, name: string) => page.locator(".contact-links").getByRole("link", { name, exact: true });
const values = (page: Page) => Promise.all(settingsFields.map((name) => field(page, name).inputValue()));

async function fill(page: Page, changes: Partial<Record<keyof SettingsValues, string>>) {
  for (const [name, value] of Object.entries(changes)) await field(page, name).fill(value);
}

async function save(page: Page, message = "Настройки сохранены.") {
  await submit(page);
  await page.locator(".form-success", { hasText: message }).waitFor();
}

// Строка настроек общая для всего стенда: после сценария возвращается как было.
function scenario(name: string, run: Scenario["run"]): Scenario {
  return {
    name,
    async run(context) {
      const original = await stored(context);
      try {
        await run(context);
      } finally {
        if (original) await saveSettings(context.stand.db, original);
        else await context.stand.db.delete(schema.settings);
      }
    },
  };
}

// Вместо открытия wa.me запоминаем, что страница хотела открыть.
export async function interceptOpen({ browser }: Context) {
  await browser.addInitScript(() => {
    const opened: unknown[][] = [];
    Object.assign(window, { opened });
    window.open = (...args) => { opened.push(args); return null; };
  });
}

export const opened = (page: Page) => page.evaluate(() => (window as unknown as { opened: string[][] }).opened);
export const orderButton = (page: Page) => page.locator(".product-order .order-button");

export const settingsScenarios: Scenario[] = [
  scenario("контакты из настроек видны на главной и в заказе", async (context) => {
    const { app, page } = context;
    const product = await addProduct(context, { title: "Пальто для заказа", price: "4500", sizes: ["M", "L"], isNew: true });
    await saveSettings(context.stand.db, none);
    await interceptOpen(context);
    await signIn(context);
    await page.getByRole("link", { name: "Настройки" }).click();
    await page.waitForURL(`${app.url}/admin/settings`);
    assert.deepEqual(await values(page), ["", "", "", ""]);

    await fill(page, {
      whatsapp: "+996 (555) 12-34-56", instagram: "@wear.shop", telegram: "wearshop_kg",
      mapUrl: " https://2gis.kg/bishkek/firm/70000001012345678 ",
    });
    await save(page);
    const saved = {
      whatsapp: "+996555123456", instagram: "https://instagram.com/wear.shop",
      telegram: "https://t.me/wearshop_kg", mapUrl: "https://2gis.kg/bishkek/firm/70000001012345678",
    };
    assert.deepEqual(await stored(context), saved);
    // Форма показывает записанное и сразу, и после перезагрузки.
    assert.deepEqual(await values(page), Object.values(saved));
    await expectNoOverflow(page);
    await screenshot(page, "settings-360");
    await page.setViewportSize({ width: 1280, height: 900 });
    await expectNoOverflow(page);
    await screenshot(page, "settings-1280");
    await page.setViewportSize({ width: 360, height: 740 });
    await page.reload();
    assert.deepEqual(await values(page), Object.values(saved));

    // Переход по ссылке без перезагрузки уже показывает новые контакты.
    await page.locator(".site-header").getByRole("link", { name: "Главная", exact: true }).click();
    await page.waitForURL(`${app.url}/`);
    for (const [name, href] of [
      ["WhatsApp", "https://wa.me/996555123456"], ["Instagram", saved.instagram],
      ["Telegram", saved.telegram], ["Мы на карте", saved.mapUrl],
    ]) {
      const link = contact(page, name);
      await link.waitFor();
      assert.equal(await link.getAttribute("href"), href);
      assert.equal(await link.getAttribute("target"), "_blank");
      assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
    }
    await expectNoOverflow(page);
    const folder = process.env.E2E_SCREENSHOTS;
    for (const [width, height] of [[360, 740], [1280, 900]]) {
      await page.setViewportSize({ width, height });
      await expectNoOverflow(page);
      if (folder) await page.locator("#contacts").screenshot({ path: `${folder}/contacts-${width}.png` });
    }
    await page.setViewportSize({ width: 360, height: 740 });

    await page.goto(`${app.url}/catalog/${product.slug}`);
    assert.ok(await orderButton(page).isDisabled(), "Кнопка заказа активна без размера");
    await page.getByRole("button", { name: "M", exact: true }).click();
    await orderButton(page).click();
    const calls = await opened(page);
    assert.equal(calls.length, 1);
    const [url, target, features] = calls[0];
    const order = new URL(url);
    assert.equal(order.origin + order.pathname, "https://wa.me/996555123456");
    assert.equal(target, "_blank");
    assert.equal(features, "noopener,noreferrer");
    const text = order.searchParams.get("text")!;
    for (const part of [product.title, "Размер: M", formatPrice(4500), `${app.url}/catalog/${product.slug}`]) {
      assert.ok(text.includes(part), `В сообщении нет «${part}»: ${text}`);
    }
  }),

  scenario("очищенный контакт скрывается, без номера заказ недоступен", async (context) => {
    const { app, stand, page } = context;
    const product = await addProduct(context, { title: "Юбка без номера", sizes: ["M"] });
    await saveSettings(stand.db, filled);
    await signIn(context);
    await page.goto(`${app.url}/admin/settings`);
    await fill(page, { whatsapp: "" });
    await save(page);
    assert.deepEqual(await stored(context), { ...filled, whatsapp: null });
    await page.goto(app.url);
    await contact(page, "Instagram").waitFor();
    assert.equal(await contact(page, "WhatsApp").count(), 0);
    await page.goto(`${app.url}/catalog/${product.slug}`);
    await page.getByRole("button", { name: "M", exact: true }).click();
    assert.ok(await orderButton(page).isDisabled());
    await page.getByText("Контакт WhatsApp магазина пока не указан.").waitFor();
    await expectNoOverflow(page);

    await page.goto(`${app.url}/admin/settings`);
    await fill(page, { instagram: "", telegram: "  ", mapUrl: "" });
    await save(page);
    assert.deepEqual(await stored(context), none);
    await page.goto(app.url);
    await page.getByText("Контакты магазина скоро появятся здесь.").waitFor();
    assert.equal(await page.locator(".contact-links a").count(), 0);

    // Строки настроек может не быть: сохранение создаёт её.
    await stand.db.delete(schema.settings);
    await page.goto(`${app.url}/admin/settings`);
    await fill(page, { whatsapp: "0555 123 456" });
    await save(page);
    assert.deepEqual(await stored(context), { ...none, whatsapp: "+996555123456" });
    assert.equal((await stand.db.select().from(schema.settings)).length, 1);
  }),

  scenario("ошибки настроек видны у полей и не теряют введённое", async (context) => {
    const { app, stand, page } = context;
    await saveSettings(stand.db, filled);
    await signIn(context);
    await page.goto(`${app.url}/admin/settings`);
    assert.deepEqual(await values(page), Object.values(filled));
    const entered = {
      whatsapp: "12345", instagram: "https://evil.example/shop", telegram: "javascript:alert(1)", mapUrl: "http://2gis.kg/bishkek",
    };
    await fill(page, entered);
    await submit(page);
    await page.locator('.editor-form [role="alert"]', { hasText: "Проверьте отмеченные поля" }).waitFor();
    for (const [name, message] of [
      ["whatsapp", "Укажите номер"], ["instagram", "на профиль в instagram.com"],
      ["telegram", "ссылка на t.me"], ["mapUrl", "из 2ГИС или Google Maps"],
    ]) {
      assert.equal(await field(page, name).getAttribute("aria-invalid"), "true", name);
      assert.ok((await page.locator(`#settings-${name}-error`).textContent())!.includes(message), name);
    }
    assert.deepEqual(await values(page), Object.values(entered));
    assert.deepEqual(await stored(context), filled);
    await expectNoOverflow(page);
    await screenshot(page, "settings-errors-360");

    // Одна ошибка не даёт записать и верные поля.
    await fill(page, { whatsapp: "+996 555 000 111", instagram: "new_shop", telegram: "new_shop" });
    await submit(page);
    await page.locator("#settings-whatsapp-error").waitFor({ state: "detached" });
    await page.locator("#settings-mapUrl-error").waitFor();
    assert.equal(await page.locator('.editor-form [aria-invalid="true"]').count(), 1);
    assert.equal(await field(page, "whatsapp").inputValue(), "+996 555 000 111");
    assert.deepEqual(await stored(context), filled);

    // Сбой записи: проверка прав проходит, а база отказывает.
    const fixed = { mapUrl: "https://maps.app.goo.gl/new" };
    await fill(page, fixed);
    await stand.db.execute(sql`create function e2e_fail() returns trigger language plpgsql as $$ begin raise exception 'stand: write disabled'; end $$`);
    await stand.db.execute(sql`create trigger e2e_fail before insert or update or delete on settings for each row execute function e2e_fail()`);
    try {
      await submit(page);
      await page.locator('.editor-form [role="alert"]', { hasText: "ошибка базы данных" }).waitFor();
      assert.deepEqual(await values(page), ["+996 555 000 111", "new_shop", "new_shop", fixed.mapUrl]);
      assert.equal(await page.locator(".form-success").count(), 0);
      assert.deepEqual(await stored(context), filled);
      assert.ok(!app.logs().includes("new_shop"), "Параметры запроса попали в лог");
    } finally {
      await stand.db.execute(sql`drop trigger e2e_fail on settings`);
      await stand.db.execute(sql`drop function e2e_fail`);
    }
    await save(page);
    assert.deepEqual(await stored(context), {
      whatsapp: "+996555000111", instagram: "https://instagram.com/new_shop", telegram: "https://t.me/new_shop", ...fixed,
    });
    assert.equal(await page.locator('.editor-form [role="alert"]').count(), 0);
  }),

  scenario("прямой POST настроек без входа не меняет базу", async (context) => {
    const { app, stand, page } = context;
    await saveSettings(stand.db, filled);
    await signIn(context);
    await page.goto(`${app.url}/admin/settings`);
    await fill(page, { whatsapp: "+996555999888" });
    const request = await capture(page, () => submit(page));
    await expectGuarded(context, request, () => stored(context), { ...filled, whatsapp: "+996555999888" });
  }),

  scenario("непроверенное значение в базе не становится опасной ссылкой", async (context) => {
    const { app, stand, page } = context;
    const product = await addProduct(context, { title: "Товар при кривом номере", sizes: ["M"] });
    await saveSettings(stand.db, {
      whatsapp: "нет номера", instagram: "javascript:alert(1)", telegram: "data:text/html,x", mapUrl: "https://2gis.kg/ok",
    });
    await page.goto(app.url);
    await contact(page, "Мы на карте").waitFor();
    assert.deepEqual(await page.locator(".contact-links a").evaluateAll((links) => links.map((link) => link.getAttribute("href"))),
      ["https://2gis.kg/ok"]);
    await page.goto(`${app.url}/catalog/${product.slug}`);
    await page.getByRole("button", { name: "M", exact: true }).click();
    assert.ok(await orderButton(page).isDisabled());
    // Форма показывает значения как есть, чтобы владелец их исправил.
    await signIn(context);
    await page.goto(`${app.url}/admin/settings`);
    assert.equal(await field(page, "instagram").inputValue(), "javascript:alert(1)");
    await submit(page);
    await page.locator("#settings-instagram-error").waitFor();
  }),

  scenario("настройки магазина на кыргызском", async (context) => {
    const { app, stand, page } = context;
    await saveSettings(stand.db, none);
    await signIn(context);
    await page.goto(`${app.url}/admin/settings`);
    await page.locator(".language-switcher").selectOption("ky");
    await page.locator("h1", { hasText: "Жөндөөлөр" }).waitFor();
    await page.getByLabel("Картага шилтеме").waitFor();
    await fill(page, { whatsapp: "1", instagram: "a b", telegram: "a b", mapUrl: `https://evil.example/${"длинный".repeat(30)}` });
    await submit(page);
    await page.locator('.editor-form [role="alert"]', { hasText: "Белгиленген талааларды текшериңиз" }).waitFor();
    assert.equal(await page.locator('.editor-form [aria-invalid="true"]').count(), 4);
    await expectNoOverflow(page);
    await fill(page, { whatsapp: "0555123456", instagram: "", telegram: "", mapUrl: `https://2gis.kg/${"a".repeat(300)}` });
    await save(page, "Жөндөөлөр сакталды.");
    await expectNoOverflow(page);
    await page.goto(app.url);
    await contact(page, "Картадан көрүү").waitFor();
    await expectNoOverflow(page);
  }),

  {
    name: "временный просмотр черновиков удалён",
    async run({ app, page }) {
      assert.equal((await page.goto(`${app.url}/studio-preview`))!.status(), 404);
    },
  },
];
