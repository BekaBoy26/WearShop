import assert from "node:assert/strict";
import { count, eq } from "drizzle-orm";
import type { Page, Request } from "playwright-core";
import { readProductImages } from "../../src/db/products-admin";
import { findAdminByEmail } from "../../src/db/admins";
import * as schema from "../../src/db/schema";
import { jpegSize, maxPhotoBytes, maxProductPhotos } from "../../src/lib/photo";
import { createSessionToken, sessionCookie } from "../../src/lib/session-token";
import { tinyJpeg } from "../tiny-jpeg";
import { expectNoOverflow, screenshot, signIn, type Context, type Scenario } from "./context";
import { addProduct, capture, expectGuarded, field, item } from "./products";

const blobHost = "https://e2estore.public.blob.vercel-storage.com/";

const urls = async ({ stand }: Context, id: number) => (await readProductImages(stand.db, id)).map((image) => image.url);
const optimized = (url: string) => `/_next/image?url=${encodeURIComponent(url)}`;
const manager = (page: Page) => page.locator(".photo-manager");
const photos = (page: Page) => page.locator(".photo-item");
const choose = (page: Page, files: Upload[]) => page.locator('input[type="file"]').setInputFiles(files);
const submit = (page: Page) => page.locator('.editor-form button[type="submit"]').click();
const titled = async ({ stand }: Context, title: string) =>
  stand.db.select().from(schema.products).where(eq(schema.products.title, title));

type Upload = { name: string; mimeType: string; buffer: Buffer };

// Публичного адреса подделки в сети нет, поэтому картинки для браузера отдаются из её памяти.
async function serveImages({ browser, blob }: Context) {
  await browser.route("**/_next/image**", (route) => {
    const url = new URL(route.request().url()).searchParams.get("url") ?? "";
    if (!url.startsWith(blobHost)) return route.continue();
    const body = blob.files.get(url);
    return body ? route.fulfill({ body, contentType: "image/jpeg" }) : route.fulfill({ status: 404 });
  });
}

// Шум почти не сжимается: такие файлы заведомо больше лимита.
async function noise(page: Page, width: number, height: number, name = "photo.png"): Promise<Upload> {
  const data = await page.evaluate(([w, h]) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const context = canvas.getContext("2d")!;
    const pixels = context.createImageData(w, h);
    for (let i = 0; i < pixels.data.length; i++) pixels.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  }, [width, height]);
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

// Снимок 40×20, который по EXIF надо повернуть на четверть оборота, как с телефона.
async function rotated(page: Page): Promise<Upload> {
  const data = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 40, height: 20 });
    canvas.getContext("2d")!.fillRect(0, 0, 20, 20);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const jpeg = Buffer.from(data, "base64");
  const exif = Buffer.from("ffe100224578696600004d4d002a00000008000101120003000000010006000000000000", "hex");
  return { name: "phone.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]) };
}

const broken: Upload = { name: "IMG_0001.heic", mimeType: "image/heic", buffer: Buffer.from("это не картинка") };

// Миниатюры загружаются лениво: прокручиваем к каждой и ждём отрисовки.
async function expectDrawn(page: Page, selector: string) {
  for (const image of await page.locator(selector).all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0
      || new Promise((resolve, reject) => { element.onload = resolve; element.onerror = reject; }));
  }
}

// Товар с уже загруженными фото и открытая страница редактирования.
async function withPhotos(context: Context, title: string, number: number) {
  const { app, page } = context;
  const created = await addProduct(context, { title });
  await serveImages(context);
  await signIn(context);
  await page.goto(`${app.url}/admin/products/${created.id}`);
  await choose(page, await Promise.all(Array.from({ length: number }, (_, index) => noise(page, 60, 40, `${index}.png`))));
  await photos(page).nth(number - 1).waitFor();
  await page.locator('.photo-manager input[type="file"]:enabled').waitFor();
  return created;
}

// Тот же запрос действия, но с другим файлом или товаром и с cookie владельца.
async function replay({ app, stand, secret }: Context, request: Request, file: Buffer, ids?: [number, number]) {
  const headers = request.headers();
  const boundary = headers["content-type"].split("boundary=")[1];
  let body = request.postDataBuffer()!;
  const start = body.indexOf("\r\n\r\n", body.indexOf("Content-Type: image/jpeg")) + 4;
  const end = body.indexOf(`\r\n--${boundary}`, start);
  assert.ok(start > 3 && end > start, "В запросе нет файла");
  body = Buffer.concat([body.subarray(0, start), file, body.subarray(end)]);
  if (ids) {
    const text = body.toString("latin1");
    assert.ok(text.includes(`[${ids[0]},`), "В запросе нет id товара");
    body = Buffer.from(text.replace(`[${ids[0]},`, `[${ids[1]},`), "latin1");
  }
  const owner = createSessionToken((await findAdminByEmail(stand.db, stand.admin.email))!, secret);
  const response = await fetch(request.url(), {
    method: "POST",
    redirect: "manual",
    headers: {
      "next-action": headers["next-action"], "content-type": headers["content-type"],
      accept: "text/x-component", origin: app.url, cookie: `${sessionCookie}=${owner}`,
      // Отклонённый по размеру запрос рвёт соединение, следующему нужно своё.
      connection: "close",
    },
    body: new Uint8Array(body),
  });
  return { status: response.status, text: await response.text() };
}

// Настоящий JPEG заданного размера: добавлены комментарии.
function padded(size: number) {
  const parts = [tinyJpeg.subarray(0, 2)];
  for (let left = size - tinyJpeg.length; left > 0;) {
    let segment = Math.min(left, 60_000);
    if (left - segment > 0 && left - segment < 4) segment -= 4;
    const comment = Buffer.alloc(segment);
    comment.writeUInt16BE(0xfffe, 0);
    comment.writeUInt16BE(segment - 2, 2);
    parts.push(comment);
    left -= segment;
  }
  return Buffer.concat([...parts, tinyJpeg.subarray(2)]);
}

export const photoScenarios: Scenario[] = [
  {
    name: "фото сжимаются, попадают в хранилище и на витрину",
    async run(context) {
      const { app, blob, page } = context;
      const created = await addProduct(context, { title: "Свитер с фотографиями", isNew: true });
      await serveImages(context);
      await signIn(context);
      await page.goto(`${app.url}/admin/products/${created.id}`);
      await manager(page).getByText("Фото пока нет.").waitFor();

      const big = await noise(page, 2400, 1800);
      assert.ok(big.buffer.length > 1024 * 1024);
      await choose(page, [big, broken, await rotated(page)]);
      await photos(page).nth(1).waitFor();
      // Ошибка одного файла не мешает остальным.
      await manager(page).locator('[role="alert"]', { hasText: "IMG_0001.heic: Не удалось прочитать файл" }).waitFor();
      await page.locator('.photo-manager input[type="file"]:enabled').waitFor();

      const saved = await urls(context, created.id);
      assert.equal(saved.length, 2);
      const sizes = saved.map((url) => {
        assert.match(url, new RegExp(`^${blobHost}products/${created.id}/[0-9a-f-]{36}\\.jpg$`));
        const file = blob.files.get(url)!;
        assert.ok(file.length <= maxPhotoBytes, `${file.length} байт`);
        return jpegSize(file)!;
      });
      assert.ok(Math.max(sizes[0].width, sizes[0].height) <= 1600);
      assert.equal(Math.round(sizes[0].width / sizes[0].height * 100), 133);
      // Поворот из EXIF учтён, мелкое фото не увеличено.
      assert.deepEqual(sizes[1], { width: 20, height: 40 });

      assert.equal(await photos(page).count(), 2);
      assert.ok((await photos(page).first().textContent())!.includes("Главное фото"));
      assert.ok((await photos(page).first().locator("img").getAttribute("src"))!.startsWith(optimized(saved[0])));
      await expectDrawn(page, ".photo-item img");
      await expectNoOverflow(page);
      await screenshot(page, "edit-360");
      await page.setViewportSize({ width: 1280, height: 900 });
      await expectDrawn(page, ".photo-item img");
      await expectNoOverflow(page);
      await screenshot(page, "edit-1280");
      await page.setViewportSize({ width: 360, height: 740 });
      await page.locator(".language-switcher").selectOption("ky");
      await manager(page).getByRole("heading", { name: "Сүрөттөр" }).waitFor();
      await expectNoOverflow(page);
      await page.locator(".language-switcher").selectOption("ru");

      const html = await (await fetch(`${app.url}/catalog/${created.slug}`)).text();
      for (const url of saved) assert.ok(html.includes(encodeURIComponent(url)), "Фото нет в HTML страницы товара");
      for (const path of ["/", "/catalog"]) {
        await page.goto(app.url + path);
        const image = page.locator(".product-card", { hasText: created.title }).first().locator("img");
        assert.ok((await image.getAttribute("src"))!.startsWith(optimized(saved[0])), path);
      }
      // Демо-картинки svg по-прежнему отдаются напрямую.
      assert.match((await page.locator(".product-card", { hasText: "Льняная рубашка" }).first().locator("img").getAttribute("src"))!, /^\/products\/shirt\.svg$/);
      await page.goto(`${app.url}/catalog/${created.slug}`);
      assert.equal(await page.locator(".gallery-thumbnails button").count(), 2);
      await expectDrawn(page, ".detail-image img, .gallery-thumbnails img");
      await page.goto(`${app.url}/admin`);
      assert.ok((await item(page, created.title).locator("img").getAttribute("src"))!.startsWith(optimized(saved[0])));

      // Оптимизатор принимает только наше хранилище и только путь товаров.
      for (const url of ["https://example.com/products/a.jpg", `${blobHost}other/a.jpg`]) {
        const response = await fetch(`${app.url}${optimized(url)}&w=640&q=75`);
        assert.equal(response.status, 400, url);
        assert.match(await response.text(), /not allowed/);
      }
    },
  },
  {
    name: "главное фото меняется, удаление убирает запись и файл",
    async run(context) {
      const { app, stand, blob, page } = context;
      const created = await withPhotos(context, "Платье с двумя фото", 2);
      const [first, second] = await urls(context, created.id);
      await photos(page).nth(1).getByRole("button", { name: "Сделать главным" }).click();
      await page.locator(`.photo-item:first-child img[src^="${optimized(second)}"]`).waitFor();
      assert.deepEqual(await urls(context, created.id), [second, first]);
      await page.goto(`${app.url}/catalog`);
      const image = page.locator(".product-card", { hasText: created.title }).locator("img");
      assert.ok((await image.getAttribute("src"))!.startsWith(optimized(second)));

      await page.goto(`${app.url}/admin/products/${created.id}`);
      const target = photos(page).first();
      await target.getByRole("button", { name: "Удалить" }).click();
      await target.getByText("Удалить это фото?").waitFor();
      await expectNoOverflow(page);
      await screenshot(page, "remove-360");
      await target.getByRole("button", { name: "Отмена" }).click();
      assert.equal(await target.getByText("Удалить это фото?").count(), 0);
      assert.equal((await urls(context, created.id)).length, 2);
      await target.getByRole("button", { name: "Удалить" }).click();
      await target.getByRole("button", { name: "Да, удалить" }).click();
      await photos(page).nth(1).waitFor({ state: "detached" });
      assert.deepEqual(await urls(context, created.id), [first]);
      assert.ok(!blob.files.has(second) && blob.files.has(first));

      // Сбой хранилища при удалении: запись убрана, ответ не сломан, причина в логе.
      blob.setMode("forbidden");
      try {
        await photos(page).first().getByRole("button", { name: "Удалить" }).click();
        await photos(page).first().getByRole("button", { name: "Да, удалить" }).click();
        await manager(page).getByText("Фото пока нет.").waitFor();
      } finally {
        blob.setMode("ok");
      }
      assert.deepEqual(await urls(context, created.id), []);
      assert.equal(await manager(page).locator('[role="alert"]').count(), 0);
      assert.match(app.logs(), /Ошибка хранилища фото/);

      // Демо-картинка удаляется только из базы.
      await stand.db.insert(schema.productImages).values({ productId: created.id, url: "/products/bag.svg" });
      await page.reload();
      await photos(page).first().getByRole("button", { name: "Удалить" }).click();
      await photos(page).first().getByRole("button", { name: "Да, удалить" }).click();
      await manager(page).getByText("Фото пока нет.").waitFor();
      assert.ok(!blob.deleted.includes("/products/bag.svg"));
    },
  },
  {
    name: "удаление товара убирает его файлы из хранилища",
    async run(context) {
      const { app, stand, blob, page } = context;
      const created = await withPhotos(context, "Кепка на удаление", 2);
      const saved = await urls(context, created.id);
      await stand.db.insert(schema.productImages).values({ productId: created.id, url: "/products/bag.svg", position: 5 });
      await page.goto(`${app.url}/admin`);
      const row = item(page, created.title);
      await row.getByRole("button", { name: "Удалить" }).click();
      await row.getByRole("button", { name: "Да, удалить" }).click();
      await row.waitFor({ state: "detached" });
      assert.deepEqual(await urls(context, created.id), []);
      for (const url of saved) assert.ok(!blob.files.has(url), url);
      assert.ok(!blob.deleted.includes("/products/bag.svg"));
    },
  },
  {
    name: "новый товар сразу с фото, повторная отправка не создаёт второй",
    async run(context) {
      const { app, blob, page } = context;
      const title = "Новинка с фотографиями";
      await serveImages(context);
      await signIn(context);
      await page.goto(`${app.url}/admin/products/new`);
      await field(page, "title").fill(title);
      await field(page, "description").fill("Создаётся вместе с фото.");
      await field(page, "price").fill("1200");
      await choose(page, [await noise(page, 900, 700), broken]);
      await page.locator('.photo-editor [role="alert"]', { hasText: "IMG_0001.heic" }).waitFor();
      await choose(page, [await noise(page, 60, 40)]);
      await page.locator(".photo-preview").nth(1).waitFor();
      await expectNoOverflow(page);
      await screenshot(page, "new-360");
      await page.setViewportSize({ width: 1280, height: 900 });
      await screenshot(page, "new-1280");
      await page.setViewportSize({ width: 360, height: 740 });

      blob.setDelay(800);
      try {
        // Две отправки подряд и ещё одна во время загрузки фото.
        await page.locator(".editor-form").evaluate((form: HTMLFormElement) => { form.requestSubmit(); form.requestSubmit(); });
        await page.getByText("Загружаем фото 1/2").waitFor();
        assert.ok(await page.locator('.editor-form button[type="submit"]').isDisabled());
        await page.locator(".editor-form").evaluate((form: HTMLFormElement) => form.requestSubmit());
        await page.waitForURL(`${app.url}/admin`);
      } finally {
        blob.setDelay(0);
      }
      const created = await titled(context, title);
      assert.equal(created.length, 1);
      const saved = await urls(context, created[0].id);
      assert.equal(saved.length, 2);
      for (const url of saved) assert.ok(blob.files.get(url)!.length <= maxPhotoBytes);
      assert.ok((await item(page, title).locator("img").getAttribute("src"))!.startsWith(optimized(saved[0])));
    },
  },
  {
    name: "сбой хранилища: понятное сообщение и один товар",
    async run(context) {
      const { app, blob, page } = context;
      const title = "Товар при сбое хранилища";
      await serveImages(context);
      await signIn(context);
      await page.goto(`${app.url}/admin/products/new`);
      await field(page, "title").fill(title);
      await field(page, "description").fill("Хранилище отвечает ошибкой.");
      await field(page, "price").fill("800");
      await choose(page, [await noise(page, 60, 40)]);
      await page.locator(".photo-preview").waitFor();
      blob.setMode("forbidden");
      let id: number;
      try {
        await submit(page);
        await page.waitForURL(/\/admin\/products\/\d+\?photos=storage$/);
        const notice = page.locator(".photo-notice");
        await notice.waitFor();
        assert.match((await notice.textContent())!, /Товар создан, но не все фото загрузились.*Хранилище фото не отвечает/);
        await expectNoOverflow(page);
        await screenshot(page, "failed-360");
        const created = await titled(context, title);
        assert.equal(created.length, 1);
        id = created[0].id;
        assert.deepEqual(await urls(context, id), []);

        // Сбой сервиса SDK повторяет, но ответ всё равно приходит.
        blob.setMode("unavailable");
        await choose(page, [await noise(page, 60, 40)]);
        await manager(page).locator('[role="alert"]', { hasText: "Хранилище фото не отвечает" }).waitFor({ timeout: 40_000 });
        assert.deepEqual(await urls(context, id), []);
      } finally {
        blob.setMode("ok");
      }
      await page.locator('.photo-manager input[type="file"]:enabled').waitFor();
      await choose(page, [await noise(page, 60, 40)]);
      await photos(page).waitFor();
      await page.waitForURL(`${app.url}/admin/products/${id}`);
      await page.locator(".photo-notice").waitFor({ state: "detached" });
      assert.equal((await urls(context, id)).length, 1);
    },
  },
  {
    name: "сервер проверяет файл, а действия с фото без входа ничего не меняют",
    async run(context) {
      const { app, stand, blob, page } = context;
      const created = await addProduct(context, { title: "Цель прямых запросов с фото" });
      const total = async () => (await stand.db.select({ value: count() }).from(schema.productImages)
        .where(eq(schema.productImages.productId, created.id)))[0].value;
      await serveImages(context);
      await signIn(context);
      const edit = `${app.url}/admin/products/${created.id}`;
      await page.goto(edit);
      const small = await noise(page, 60, 40);
      const upload = await capture(page, () => choose(page, [small]));
      await expectGuarded(context, upload, total, 1);

      const files = blob.files.size;
      const rejected: [string, Buffer, string, [number, number]?][] = [
        ["PNG", small.buffer, "invalid"],
        ["SVG", Buffer.from("<svg onload=alert(1)></svg>"), "invalid"],
        ["пустой", Buffer.alloc(0), "invalid"],
        ["больше 300 КБ", padded(maxPhotoBytes + 1), "invalid"],
        ["чужой id", tinyJpeg, "missing", [created.id, 999999]],
      ];
      for (const [name, file, reason, ids] of rejected) {
        const response = await replay(context, upload, file, ids);
        assert.ok(response.text.includes(`"${reason}"`), `${name}: ${response.text}`);
        assert.equal(await total(), 1, name);
        assert.equal(blob.files.size, files, name);
      }
      // Тело сверх лимита Next отклоняет сам, обрывая соединение или отвечая ошибкой.
      assert.notEqual((await replay(context, upload, padded(2 * 1024 * 1024)).catch(() => ({ status: 0 }))).status, 200);
      assert.equal(await total(), 1);
      // Ровно 300 КБ проходит.
      assert.equal(padded(maxPhotoBytes).length, maxPhotoBytes);
      await replay(context, upload, padded(maxPhotoBytes));
      assert.equal(await total(), 2);

      // Лимит числа фото.
      await stand.db.insert(schema.productImages).values(Array.from({ length: maxProductPhotos - 2 }, () => ({ productId: created.id, url: "/products/bag.svg", position: 9 })));
      const before = blob.files.size;
      assert.ok((await replay(context, upload, tinyJpeg)).text.includes('"limit"'));
      assert.equal(await total(), maxProductPhotos);
      assert.equal(blob.files.size, before);
      await page.goto(edit);
      assert.ok(await page.locator('.photo-manager input[type="file"]').isDisabled());
      await manager(page).getByText("У товара может быть не больше 10 фото.").waitFor();

      const order = () => urls(context, created.id);
      const [first, second, ...rest] = await order();
      const cover = await capture(page, () => photos(page).nth(1).getByRole("button", { name: "Сделать главным" }).click());
      await expectGuarded(context, cover, order, [second, first, ...rest]);

      await page.goto(edit);
      await photos(page).first().getByRole("button", { name: "Удалить" }).click();
      const remove = await capture(page, () => photos(page).first().getByRole("button", { name: "Да, удалить" }).click());
      await expectGuarded(context, remove, order, [first, ...rest]);
      assert.ok(!blob.files.has(second) && blob.files.has(first));
    },
  },
  {
    name: "без настроенного хранилища админка работает и объясняет причину",
    async run(context) {
      const { blob, page } = context;
      const app = await context.startApp({ BLOB_READ_WRITE_TOKEN: "" });
      try {
        const created = await addProduct(context, { title: "Товар без хранилища" });
        const files = blob.files.size;
        await signIn({ ...context, app });
        await page.goto(`${app.url}/admin/products/${created.id}`);
        await choose(page, [await noise(page, 60, 40)]);
        await manager(page).locator('[role="alert"]', { hasText: "Хранилище фото не настроено на сервере." }).waitFor();
        await expectNoOverflow(page);
        await field(page, "title").fill("Товар без хранилища, изменён");
        await submit(page);
        await page.waitForURL(`${app.url}/admin`);

        await page.goto(`${app.url}/admin/products/new`);
        await field(page, "title").fill("Новый без хранилища");
        await field(page, "description").fill("Фото не загрузится.");
        await field(page, "price").fill("500");
        await choose(page, [await noise(page, 60, 40)]);
        await page.locator(".photo-preview").waitFor();
        await submit(page);
        await page.waitForURL(/\/admin\/products\/\d+\?photos=notConfigured$/);
        await page.locator(".photo-notice", { hasText: "Хранилище фото не настроено" }).waitFor();
        assert.equal((await titled(context, "Новый без хранилища")).length, 1);
        assert.equal(blob.files.size, files);
      } finally {
        app.stop();
      }
    },
  },
  {
    name: "выбранное для нового товара фото можно убрать до создания",
    async run(context) {
      const { app, blob, page } = context;
      const files = blob.files.size;
      await signIn(context);
      await page.goto(`${app.url}/admin/products/new`);
      await choose(page, [await noise(page, 900, 700, "draft.png")]);
      await page.locator(".photo-preview img[alt='draft.jpg']").waitFor();
      await expectNoOverflow(page);
      await page.locator(".photo-preview").getByRole("button", { name: "Удалить" }).click();
      await page.locator(".photo-preview").waitFor({ state: "detached" });
      assert.equal(blob.files.size, files, "Фото отправлено до создания товара");
    },
  },
];
