// Приёмка: путь покупателя, два языка, 404 и ошибки, метаданные и ширины экранов.
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import type { Page } from "playwright-core";
import { readSettings, saveSettings } from "../../src/db/settings";
import * as schema from "../../src/db/schema";
import { seed } from "../../src/db/seed";
import { translations, type Language } from "../../src/lib/translations";
import { expectNoOverflow, screenshot, signIn, type Context, type Scenario } from "./context";
import { addProduct, item } from "./products";
import { interceptOpen, opened, orderButton } from "./settings";

const phone = "+996555123456";
const contacts = {
  whatsapp: phone, instagram: "https://instagram.com/wearshop", telegram: "https://t.me/wearshop", mapUrl: "https://go.2gis.com/wearshop",
};
const number = (value: number) => new Intl.NumberFormat("ru-RU").format(value);

const card = (page: Page, title: string) => page.locator(".product-card", { hasText: title });
const titles = (page: Page) => page.locator(".product-card h3").allTextContents();
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name }).waitFor();
const setLanguage = async (page: Page, language: Language) => {
  await page.locator(".language-switcher").selectOption(language);
  await page.locator(`html[lang="${language}"]`).waitFor();
};

async function addImages({ stand }: Context, productId: number, ...urls: string[]) {
  await stand.db.insert(schema.productImages).values(urls.map((url, position) => ({ productId, url, position })));
}

// Ошибки гидрации React в сборке пишет только в консоль.
function reactErrors(page: Page) {
  const found: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /Minified React error|hydrat/i.test(message.text())) found.push(message.text());
  });
  return found;
}

// Строки интерфейса, которые в кыргызском режиме не должны остаться по-русски.
const russianOnly = new Set<string>([
  ...Object.entries(translations.ru)
    .filter(([key, value]) => value !== (translations.ky as Record<string, string>)[key])
    .map(([, value]) => value),
  "One size",
]);

// Видимый текст и подписи для скринридера. Названия и описания товаров из базы сюда не совпадают целиком.
async function untranslated(page: Page) {
  const texts = await page.evaluate(() => {
    const result: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!["SCRIPT", "STYLE"].includes(node.parentElement!.tagName)) result.push(node.textContent ?? "");
    }
    for (const element of document.querySelectorAll("body *")) {
      for (const name of ["aria-label", "placeholder", "alt", "title"]) result.push(element.getAttribute(name) ?? "");
    }
    return result;
  });
  return texts.map((text) => text.trim()).filter((text) =>
    russianOnly.has(text) || russianOnly.has(text.replace(/[\s:…]*[\d/]*…?$/, "")) || text.includes("One size"));
}

// Всё, на что нажимают пальцем, не меньше 40 px по обеим сторонам.
async function expectTapTargets(page: Page) {
  const small = await page.evaluate(() => {
    const selector = 'a[href]:not(.skip-link), button, select, textarea, input:not([type="hidden"]):not([type="checkbox"]):not([type="file"]), label.editor-check, label.file-button';
    return [...document.querySelectorAll(selector)]
      .filter((element) => element.checkVisibility())
      .map((element) => {
        const { width, height } = element.getBoundingClientRect();
        return { text: `${element.tagName} ${element.textContent?.trim().slice(0, 30)}`, width: Math.round(width), height: Math.round(height) };
      })
      .filter(({ width, height }) => width < 40 || height < 40);
  });
  assert.deepEqual(small, [], `Мелкие зоны нажатия на ${page.url()}`);
}

async function loadImages(page: Page) {
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((image) => {
      image.loading = "eager";
      return image.decode().catch(() => {});
    }));
  });
}

const widths = [360, 390, 768, 1024, 1280, 1440];

// Обе локали на всех ширинах. Все замечания собираются, чтобы увидеть их разом.
async function inspect(page: Page, name: string, problems: string[]) {
  for (const language of ["ru", "ky"] as const) {
    await setLanguage(page, language);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const check of [expectNoOverflow, expectTapTargets]) {
        await check(page).catch((error: assert.AssertionError) => {
          problems.push(`${name} ${width} ${language}: ${error.message.split("\n")[0]} ${JSON.stringify(error.actual)}`);
        });
      }
      if (process.env.E2E_SCREENSHOTS) {
        await loadImages(page);
        await screenshot(page, `${name}-${width}-${language}`);
      }
    }
    if (language === "ky") {
      for (const text of await untranslated(page)) problems.push(`${name}: не переведено «${text}»`);
    }
  }
  await setLanguage(page, "ru");
  await page.setViewportSize({ width: 360, height: 740 });
}

// Без вложенных функций внутри evaluate: tsx добавляет к ним помощник, которого нет на странице.
const headSelectors = {
  description: 'meta[name="description"]',
  robots: 'meta[name="robots"]',
  ogTitle: 'meta[property="og:title"]',
  ogDescription: 'meta[property="og:description"]',
  ogSite: 'meta[property="og:site_name"]',
  canonical: 'link[rel="canonical"]',
  themeColor: 'meta[name="theme-color"]',
  icon: 'link[rel="icon"]',
};
type Head = Record<keyof typeof headSelectors | "title", string | null>;

const head = (page: Page) => page.evaluate((selectors) => Object.fromEntries([
  ["title", document.title],
  ...Object.entries(selectors).map(([name, selector]) => {
    const element = document.querySelector(selector);
    return [name, element?.getAttribute("content") ?? element?.getAttribute("href") ?? null];
  }),
]), headSelectors) as Promise<Head>;

async function sitemap(url: string) {
  const response = await fetch(`${url}/sitemap.xml`);
  assert.equal(response.status, 200);
  return [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
}

export const acceptanceScenarios: Scenario[] = [
  {
    name: "путь покупателя: поиск с фильтрами, размер и заказ на двух языках",
    async run(context) {
      const { app, stand, page } = context;
      const errors = reactErrors(page);
      const title = "Плащ приёмки Өрүк";
      const product = await addProduct(context, { title, price: "5200", oldPrice: "6000", gender: "women", sizes: ["S", "M"], isNew: true });
      await addProduct(context, { title: "Плащ приёмки детский", gender: "kids", sizes: ["116"] });
      await saveSettings(stand.db, contacts);
      await interceptOpen(context);

      await page.goto(app.url);
      await page.locator(".hero .primary-link").click();
      await page.waitForURL(`${app.url}/catalog`);
      const all = (await titles(page)).length;
      await page.getByLabel("Поиск по названию").fill("  ПЛАЩ приёмки ");
      await page.getByLabel("Категория").selectOption("clothing");
      await page.getByLabel("Пол").selectOption("women");
      await page.getByLabel("Метка").selectOption("sale");
      assert.deepEqual(await titles(page), [title]);
      await page.getByLabel("Метка").selectOption("new");
      assert.deepEqual(await titles(page), [title]);
      await page.getByLabel("Пол").selectOption("men");
      await page.getByText("По вашим условиям ничего не найдено.").waitFor();
      await page.locator(".catalog-empty").getByRole("button", { name: "Сбросить фильтры" }).click();
      await card(page, title).waitFor();
      assert.equal((await titles(page)).length, all);
      assert.equal(new URL(page.url()).search, "");
      assert.equal(await page.getByLabel("Поиск по названию").inputValue(), "");

      await card(page, title).locator(".card-link").click();
      await page.waitForURL(`${app.url}/catalog/${product.slug}`);
      assert.ok(await orderButton(page).isDisabled(), "Кнопка заказа активна без размера");
      await page.getByRole("button", { name: "M", exact: true }).click();

      const link = `${app.url}/catalog/${product.slug}`;
      await orderButton(page).click();
      await setLanguage(page, "ky");
      await orderButton(page).click();
      assert.deepEqual((await opened(page)).map(([url]) => {
        const order = new URL(url);
        return [order.origin + order.pathname, order.searchParams.get("text")];
      }), [
        ["https://wa.me/996555123456", `Здравствуйте! Хочу заказать ${title}. Размер: M. Цена: ${number(5200)} сом. ${link}`],
        ["https://wa.me/996555123456", `Саламатсызбы! ${title} товарын алгым келет. Өлчөмү: M. Баасы: ${number(5200)} сом. ${link}`],
      ]);

      // Выбор языка переживает перезагрузку и переходы.
      await page.reload();
      await page.getByRole("button", { name: "WhatsApp аркылуу буйрутма берүү" }).waitFor();
      await page.locator(".site-header").getByRole("link", { name: "Башкы бет", exact: true }).click();
      await page.waitForURL(`${app.url}/`);
      await heading(page, "Бүт үй-бүлөгө кийим");
      assert.equal(await page.locator("html").getAttribute("lang"), "ky");
      await setLanguage(page, "ru");
      await page.reload();
      await heading(page, "Одежда для всей семьи");
      assert.deepEqual(errors, []);
    },
  },
  {
    name: "без localStorage сайт работает и язык держится в пределах вкладки",
    async run(context) {
      const { app, page, browser } = context;
      const product = await addProduct(context, { title: "Товар без хранилища браузера" });
      // Приватный режим: любое обращение к localStorage бросает исключение, в другом варианте только запись.
      // Скрипт строкой: в функцию tsx добавляет помощник, которого нет на странице.
      await browser.addInitScript(`{
        const denied = () => { throw new DOMException("denied", "SecurityError"); };
        if (location.search.includes("readonly")) Storage.prototype.setItem = denied;
        else Object.defineProperty(window, "localStorage", { get: denied });
      }`);
      for (const start of ["/", "/?readonly"]) {
        await page.goto(app.url + start);
        await heading(page, "Одежда для всей семьи");
        assert.equal(await page.evaluate("try { localStorage.setItem('probe', '1'); 'open' } catch { 'denied' }"), "denied");
        await setLanguage(page, "ky");
        await heading(page, "Бүт үй-бүлөгө кийим");
        await page.locator(".hero .primary-link").click();
        await page.waitForURL(`${app.url}/catalog`);
        await heading(page, "Каталог");
        await card(page, product.title).getByRole("button", { name: "Тандалмаларга кошуу" }).click();
        await card(page, product.title).locator(".card-link").click();
        await page.getByRole("button", { name: "WhatsApp аркылуу буйрутма берүү" }).waitFor();
        await setLanguage(page, "ru");
        await page.getByRole("button", { name: "Заказать в WhatsApp" }).waitFor();
      }
    },
  },
  {
    name: "избранное сохраняется и убирается, галерея переключает фото",
    async run(context) {
      const { app, page } = context;
      const product = await addProduct(context, { title: "Товар с двумя фото для галереи" });
      await addImages(context, product.id, "/products/dress.svg", "/products/bag.svg");

      await page.goto(`${app.url}/favorites`);
      await page.getByText("В избранном пока нет товаров.").waitFor();
      await page.locator(".catalog-empty").getByRole("link", { name: "Смотреть каталог" }).click();
      await page.waitForURL(`${app.url}/catalog`);
      await card(page, product.title).getByRole("button", { name: "Добавить в избранное" }).click();
      await page.goto(`${app.url}/favorites`);
      await card(page, product.title).waitFor();
      await page.reload();
      await card(page, product.title).getByRole("button", { name: "Удалить из избранного" }).click();
      await page.getByText("В избранном пока нет товаров.").waitFor();

      await page.goto(`${app.url}/catalog/${product.slug}`);
      const main = page.locator(".detail-image img");
      const thumbnails = page.locator(".gallery-thumbnails button");
      assert.equal(await main.getAttribute("src"), "/products/dress.svg");
      await page.getByRole("button", { name: "фото 2" }).click();
      assert.equal(await main.getAttribute("src"), "/products/bag.svg");
      assert.deepEqual(await thumbnails.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-pressed"))), ["false", "true"]);
    },
  },
  {
    name: "своя 404 на двух языках",
    async run(context) {
      const { app, page } = context;
      const hidden = await addProduct(context, { title: "Снятый с продажи товар", isHidden: true });
      for (const path of ["/no-such-page", "/catalog/no-such-product", `/catalog/${hidden.slug}`]) {
        const response = await page.goto(app.url + path);
        assert.equal(response!.status(), 404, path);
        await heading(page, "Страница не найдена");
        assert.match((await head(page)).robots!, /noindex/);
        assert.equal(await page.locator("main").count(), 1);
      }
      await setLanguage(page, "ky");
      await heading(page, "Барак табылган жок");
      assert.deepEqual(await untranslated(page), []);
      await page.locator("main").getByRole("link", { name: "Каталогду ачуу" }).click();
      await page.waitForURL(`${app.url}/catalog`);
    },
  },
  {
    name: "при недоступной базе витрина показывает свою ошибку, повтор восстанавливает страницу",
    async run(context) {
      const { app, stand, page } = context;
      const product = await addProduct(context, { title: "Товар при отключённой базе" });
      const message = "Не удалось открыть страницу";
      const retry = () => page.getByRole("button", { name: "Повторить" }).click();
      try {
        for (const path of ["/", "/catalog", `/catalog/${product.slug}`, "/favorites"]) {
          stand.setOffline(true);
          await page.goto(app.url + path);
          await heading(page, message);
          assert.equal(await page.locator("main").getByRole("link", { name: "Открыть каталог" }).getAttribute("href"), "/catalog");
          assert.equal(await page.locator("main").count(), 1);
          stand.setOffline(false);
          await retry();
          await page.getByRole("heading", { level: 1, name: message }).waitFor({ state: "detached" });
          await page.locator("main h1, main h2").first().waitFor();
        }
        stand.setOffline(true);
        await page.goto(`${app.url}/catalog`);
        await setLanguage(page, "ky");
        await heading(page, "Баракты ачуу мүмкүн болбоду");
        assert.deepEqual(await untranslated(page), []);
        await expectNoOverflow(page);
      } finally {
        stand.setOffline(false);
      }
    },
  },
  {
    name: "метаданные страниц, иконка, robots и sitemap",
    async run(context) {
      const { app, stand, page } = context;
      const visible = await addProduct(context, { title: "Товар для карты сайта" });
      const hidden = await addProduct(context, { title: "Скрытый из карты сайта", isHidden: true });
      const seen = new Map<string, Head>();
      for (const path of ["/", "/catalog", `/catalog/${visible.slug}`, "/favorites", "/login", "/no-such-page"]) {
        await page.goto(app.url + path);
        const meta = await head(page);
        assert.ok(meta.title && meta.description, `${path}: нет title или description`);
        assert.equal(meta.ogTitle, meta.title, `${path}: og:title`);
        assert.equal(meta.ogDescription, meta.description, `${path}: og:description`);
        assert.equal(meta.ogSite, "WearShop", `${path}: og:site_name`);
        assert.equal(meta.themeColor, "#faf6ef");
        assert.equal(/noindex/.test(meta.robots ?? ""), ["/favorites", "/login", "/no-such-page"].includes(path), `${path}: robots`);
        seen.set(path, meta);
      }
      assert.equal(new Set([...seen.values()].map((meta) => meta.title)).size, seen.size, "Повторяются title");
      assert.equal(new Set([...seen.values()].map((meta) => meta.description)).size, seen.size, "Повторяются description");
      assert.equal(seen.get(`/catalog/${visible.slug}`)!.canonical, `http://localhost:3000/catalog/${visible.slug}`);
      assert.equal(seen.get("/catalog")!.canonical, "http://localhost:3000/catalog");

      const icon = await fetch(new URL(seen.get("/")!.icon!, app.url));
      assert.equal(icon.status, 200);
      assert.match(icon.headers.get("content-type")!, /svg/);

      const robots = await (await fetch(`${app.url}/robots.txt`)).text();
      for (const line of ["Disallow: /admin", "Disallow: /login", "Sitemap: http://localhost:3000/sitemap.xml"]) {
        assert.ok(robots.includes(line), line);
      }
      const urls = await sitemap(app.url);
      for (const path of ["/", "/catalog", `/catalog/${visible.slug}`]) assert.ok(urls.includes(new URL(path, "http://localhost:3000").href), path);
      assert.ok(!urls.some((url) => url.includes(hidden.slug) || /admin|login|favorites/.test(url)), urls.join(" "));

      await signIn(context);
      const admin = new Set<string>();
      for (const path of ["/admin", "/admin/products/new", `/admin/products/${visible.id}`, "/admin/settings"]) {
        await page.goto(app.url + path);
        const meta = await head(page);
        assert.match(meta.robots!, /noindex/);
        admin.add(`${meta.title}|${meta.description}`);
        assert.notEqual(meta.description, seen.get("/")!.description, `${path}: нет своего description`);
      }
      assert.equal(admin.size, 4);

      stand.setOffline(true);
      try {
        assert.deepEqual(await sitemap(app.url), ["http://localhost:3000/", "http://localhost:3000/catalog"]);
      } finally {
        stand.setOffline(false);
      }
      const variants: [Record<string, string>, string][] = [
        [{ DATABASE_URL: "" }, "http://localhost:3000"],
        [{ VERCEL_URL: "preview.example.test" }, "https://preview.example.test"],
        [{ VERCEL_URL: "preview.example.test", VERCEL_PROJECT_PRODUCTION_URL: "shop.example.test" }, "https://shop.example.test"],
      ];
      for (const [env, base] of variants) {
        const other = await context.startApp(env);
        try {
          assert.ok((await sitemap(other.url)).includes(`${base}/catalog`), base);
          await page.goto(`${other.url}/catalog`);
          assert.equal((await head(page)).canonical, `${base}/catalog`);
        } finally {
          other.stop();
        }
      }
    },
  },
  {
    name: "ширины 360–1440 на двух языках: без прокрутки вбок, крупные зоны нажатия, всё переведено",
    async run(context) {
      const { app, stand, page } = context;
      const errors = reactErrors(page);
      const problems: string[] = [];
      const original = await readSettings(stand.db);
      // Каталог как у настоящего магазина, без товаров из других сценариев.
      await stand.db.delete(schema.products);
      await seed(stand.db);
      const bag = (await stand.db.select().from(schema.products).where(eq(schema.products.slug, "canvas-bag")))[0];
      const shirt = (await stand.db.select().from(schema.products).where(eq(schema.products.slug, "linen-shirt")))[0];
      await stand.db.insert(schema.productImages).values({ productId: shirt.id, url: "/products/dress.svg", position: 1 });
      await saveSettings(stand.db, contacts);
      try {
        const open = async (path: string, name: string) => {
          await page.goto(app.url + path);
          await inspect(page, name, problems);
        };
        await open("/", "home");
        await open("/catalog", "catalog");
        await open("/catalog?search=нет-такого", "catalog-empty");
        await open("/catalog/linen-shirt", "product");
        const disabled = page.locator(".size-option:disabled").first();
        assert.equal(await disabled.evaluate((element) => getComputedStyle(element).textDecorationLine), "line-through");
        await open("/catalog/canvas-bag", "product-one-size");
        await page.locator(".favorite-button").first().click();
        await open("/favorites", "favorites");
        await open("/no-such-page", "not-found");
        await open("/login", "login");
        await signIn(context);
        await open("/admin", "admin");
        await item(page, shirt.title).getByRole("button", { name: "Удалить" }).click();
        await inspect(page, "admin-remove", problems);
        await open("/admin/products/new", "product-new");
        await open(`/admin/products/${shirt.id}`, "product-edit");
        await open(`/admin/products/${bag.id}`, "product-edit-one-size");
        await open("/admin/settings", "settings");
        // Дальше ошибки в консоли ожидаемы: сервер без базы.
        assert.deepEqual(errors, [], "Ошибки гидрации");
        stand.setOffline(true);
        await open("/catalog", "error");
      } finally {
        stand.setOffline(false);
        if (original) await saveSettings(stand.db, original);
      }
      assert.deepEqual(problems, []);
    },
  },
];
