import assert from "node:assert/strict";
import { count, eq, sql } from "drizzle-orm";
import type { Page, Request } from "playwright-core";
import { findAdminByEmail } from "../../src/db/admins";
import { createProduct, readProductById } from "../../src/db/products-admin";
import * as schema from "../../src/db/schema";
import { seed } from "../../src/db/seed";
import { formatPrice } from "../../src/lib/price";
import { validateProduct, emptyProductDraft, type ProductDraft } from "../../src/lib/product-input";
import { createSessionToken, sessionCookie } from "../../src/lib/session-token";
import { expectNoOverflow, expectPath, signIn, type Context, type Scenario } from "./context";

const { products } = schema;

// Быстрая подготовка товара напрямую в базе стенда. Названия уникальны для каждого сценария.
export async function addProduct({ stand }: Context, draft: Partial<ProductDraft> & { title: string }) {
  const result = validateProduct({ ...emptyProductDraft, description: "Описание для проверки.", price: "1500", sizes: ["M"], ...draft });
  assert.ok("values" in result);
  return createProduct(stand.db, result.values);
}

async function findByTitle({ stand }: Context, title: string) {
  return (await stand.db.select().from(products).where(eq(products.title, title)))[0] ?? null;
}

async function total({ stand }: Context) {
  return (await stand.db.select({ value: count() }).from(products))[0].value;
}

export const field = (page: Page, name: string) => page.locator(`.editor-form [name="${name}"]`);
const size = (page: Page, name: string) => page.locator(".size-field").getByRole("button", { name, exact: true });
export const item = (page: Page, title: string) => page.locator(".admin-product", { hasText: title });
const card = (page: Page, title: string) => page.locator(".product-card", { hasText: title });
// Первая форма на странице — товара: в черновиках ниже есть ещё форма контактов.
const submit = (page: Page) => page.locator('.editor-form button[type="submit"]').first().click();

async function fill(page: Page, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) await field(page, name).fill(value);
}

// Все ли адреса товара на витрине совпадают с ожиданием: виден он или нет.
async function expectOnStorefront({ app, page }: Context, product: { title: string; slug: string }, visible: boolean) {
  for (const path of ["/", "/catalog", "/favorites"]) {
    await page.goto(app.url + path);
    // Избранное читается из localStorage после гидрации.
    if (path === "/favorites") await page.locator(".product-grid, .catalog-empty").waitFor();
    if (visible) await card(page, product.title).first().waitFor();
    else assert.equal(await card(page, product.title).count(), 0, `${product.title} виден на ${path}`);
  }
  const response = await page.goto(`${app.url}/catalog/${product.slug}`);
  assert.equal(response!.status(), visible ? 200 : 404);
}

// Запрос серверного действия перехватывается и не доходит до приложения.
export async function capture(page: Page, act: () => Promise<unknown>) {
  let found: (request: Request) => void;
  const captured = new Promise<Request>((resolve) => { found = resolve; });
  await page.route("**/admin**", (route) => {
    const request = route.request();
    if (request.method() === "POST" && "next-action" in request.headers()) found(request);
    else return route.continue();
  });
  await act();
  const request = await captured;
  await page.goto("about:blank");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  return request;
}

// Повтор действия без cookie и с поддельной не меняет базу, с настоящей — меняет.
export async function expectGuarded(context: Context, request: Request, state: () => Promise<unknown>, changed: unknown) {
  const { app, stand, secret } = context;
  const before = await state();
  assert.notDeepEqual(before, changed, "Проверка ничего не различает");
  const headers = request.headers();
  const replay = (cookie?: string) => fetch(request.url(), {
    method: "POST",
    redirect: "manual",
    headers: {
      "next-action": headers["next-action"], "content-type": headers["content-type"],
      accept: "text/x-component", origin: app.url,
      ...(cookie ? { cookie: `${sessionCookie}=${cookie}` } : {}),
    },
    body: new Uint8Array(request.postDataBuffer()!),
  });
  for (const cookie of [undefined, "1.9999999999.forged.forged"]) {
    const response = await replay(cookie);
    assert.match(response.headers.get("x-action-redirect") ?? "", /^\/login/);
    await response.text();
    assert.deepEqual(await state(), before, "Действие выполнилось без входа");
  }
  const owner = createSessionToken((await findAdminByEmail(stand.db, stand.admin.email))!, secret);
  await (await replay(owner)).text();
  assert.deepEqual(await state(), changed, "Контрольный запрос с входом не изменил базу");
}

export const productScenarios: Scenario[] = [
  {
    name: "товар из формы виден в каталоге и на своей странице",
    async run(context) {
      const { app, page } = context;
      const title = "Тёплый свитер Өрүк";
      await signIn(context);
      await page.getByRole("link", { name: "Добавить товар" }).click();
      await page.waitForURL(`${app.url}/admin/products/new`);
      await fill(page, { title, description: "Мягкий свитер на прохладные дни.", price: "2500", oldPrice: "3000", customSizes: "48, 50 ,48," });
      // Порядок нажатий не влияет на порядок размеров.
      await size(page, "L").click();
      await size(page, "M").click();
      assert.equal(await size(page, "M").getAttribute("aria-pressed"), "true");
      assert.equal(await size(page, "S").getAttribute("aria-pressed"), "false");
      await field(page, "isNew").check();
      await expectNoOverflow(page);
      await submit(page);
      await page.waitForURL(`${app.url}/admin`);

      const saved = (await findByTitle(context, title))!;
      assert.equal(saved.slug, "tyoplyy-sviter-oruk");
      assert.deepEqual(saved.sizes, ["M", "L", "48", "50"]);
      const row = item(page, title);
      for (const text of [formatPrice(2500), formatPrice(3000), "Новинка", "Скидка", "M, L, 48, 50"]) {
        assert.ok((await row.textContent())!.includes(text), `В списке админки нет «${text}»`);
      }
      await expectNoOverflow(page);

      await page.goto(`${app.url}/catalog`);
      for (const text of [formatPrice(2500), formatPrice(3000), "Новинка", "Скидка", "M, L, 48, 50"]) {
        assert.ok((await card(page, title).textContent())!.includes(text), `На карточке нет «${text}»`);
      }
      await card(page, title).locator("a").click();
      await page.waitForURL(`${app.url}/catalog/${saved.slug}`);
      await page.getByRole("heading", { level: 1, name: title }).waitFor();
      const price = (await page.locator(".detail-price").textContent())!;
      assert.ok(price.includes(formatPrice(2500)) && price.includes(formatPrice(3000)));
      for (const option of ["M", "L", "48", "50"]) assert.ok(await page.getByRole("button", { name: option, exact: true }).isEnabled());
      assert.ok(await page.getByRole("button", { name: "S", exact: true }).isDisabled());
      await expectNoOverflow(page);
      await page.goto(app.url);
      await card(page, title).first().waitFor();

      // Тот же заголовок и сразу скрытый товар.
      await page.goto(`${app.url}/admin/products/new`);
      await fill(page, { title, description: "Второй такой же.", price: "100" });
      await field(page, "isHidden").check();
      await submit(page);
      await page.waitForURL(`${app.url}/admin`);
      await item(page, title).locator(".hidden-label").waitFor();
      const all = await context.stand.db.select().from(products).where(eq(products.title, title));
      const second = all.find((product) => product.id !== saved.id)!;
      assert.equal(second.slug, "tyoplyy-sviter-oruk-2");
      assert.equal(second.isHidden, true);
      assert.equal((await page.goto(`${app.url}/catalog/${second.slug}`))!.status(), 404);
    },
  },
  {
    name: "изменение товара сохраняет адрес и отражается на витрине",
    async run(context) {
      const { app, stand, page } = context;
      const created = await addProduct(context, {
        title: "Куртка до изменения", price: "4000", oldPrice: "5000", gender: "men", sizes: ["M", "XL", "54"], isNew: true,
      });
      await signIn(context);
      await item(page, "Куртка до изменения").getByRole("link", { name: "Изменить" }).click();
      await page.waitForURL(`${app.url}/admin/products/${created.id}`);
      assert.equal(await field(page, "title").inputValue(), "Куртка до изменения");
      assert.equal(await field(page, "price").inputValue(), "4000");
      assert.equal(await field(page, "oldPrice").inputValue(), "5000");
      assert.equal(await field(page, "gender").inputValue(), "men");
      assert.equal(await field(page, "customSizes").inputValue(), "54");
      assert.ok(await field(page, "isNew").isChecked());
      assert.equal(await size(page, "XL").getAttribute("aria-pressed"), "true");
      await expectNoOverflow(page);

      await fill(page, { title: "Ботинки после изменения", price: "4200", oldPrice: "", customSizes: "" });
      await field(page, "category").selectOption("shoes");
      await field(page, "gender").selectOption("kids");
      // Выбранные до смены категории размеры остаются на виду, пока их не отожмут.
      await size(page, "M").click();
      await size(page, "XL").click();
      assert.equal(await size(page, "M").count(), 0);
      await size(page, "30").click();
      await field(page, "isNew").uncheck();
      await submit(page);
      await page.waitForURL(`${app.url}/admin`);
      await item(page, "Ботинки после изменения").waitFor();

      const saved = (await readProductById(stand.db, created.id))!;
      assert.equal(saved.slug, created.slug);
      assert.deepEqual(
        [saved.title, saved.price, saved.oldPrice, saved.category, saved.gender, saved.sizes, saved.isNew],
        ["Ботинки после изменения", 4200, null, "shoes", "kids", ["30"], false],
      );
      await page.goto(`${app.url}/catalog`);
      assert.equal(await card(page, "Куртка до изменения").count(), 0);
      assert.ok((await card(page, "Ботинки после изменения").textContent())!.includes(formatPrice(4200)));
      await page.goto(`${app.url}/catalog/${created.slug}`);
      await page.getByRole("heading", { level: 1, name: "Ботинки после изменения" }).waitFor();
    },
  },
  {
    name: "скрытый товар не виден покупателям и возвращается после показа",
    async run(context) {
      const { app, page } = context;
      const title = "Шарф для скрытия";
      const created = await addProduct(context, { title, category: "accessories", sizes: ["One size"], isNew: true });
      await page.goto(`${app.url}/catalog/${created.slug}`);
      await page.getByRole("button", { name: "Добавить в избранное" }).click();
      await page.getByRole("button", { name: "Удалить из избранного" }).waitFor();
      await expectOnStorefront(context, { title, slug: created.slug }, true);

      await signIn(context);
      await item(page, title).getByRole("button", { name: "Скрыть" }).click();
      await item(page, title).getByRole("button", { name: "Показать" }).waitFor();
      await item(page, title).locator(".hidden-label").waitFor();
      await expectNoOverflow(page);
      // Переход по ссылке без перезагрузки тоже показывает новые данные.
      await page.locator(".site-header").getByRole("link", { name: "Каталог" }).click();
      await page.waitForURL(`${app.url}/catalog`);
      await page.locator(".product-card").first().waitFor();
      assert.equal(await card(page, title).count(), 0);
      await expectOnStorefront(context, { title, slug: created.slug }, false);

      await page.goto(`${app.url}/admin`);
      await item(page, title).getByRole("button", { name: "Показать" }).click();
      await item(page, title).getByRole("button", { name: "Скрыть" }).waitFor();
      await expectOnStorefront(context, { title, slug: created.slug }, true);
    },
  },
  {
    name: "удаление требует подтверждения",
    async run(context) {
      const { app, stand, page } = context;
      const title = "Ремень для удаления";
      const created = await addProduct(context, { title });
      await stand.db.insert(schema.productImages).values({ productId: created.id, url: "/products/bag.svg" });
      await signIn(context);
      const row = item(page, title);
      await row.getByRole("button", { name: "Удалить" }).click();
      await row.getByText("Удалить товар навсегда?").waitFor();
      await expectNoOverflow(page);
      await row.getByRole("button", { name: "Отмена" }).click();
      await row.getByRole("button", { name: "Скрыть" }).waitFor();
      assert.equal(await row.getByText("Удалить товар навсегда?").count(), 0);
      assert.ok(await readProductById(stand.db, created.id));

      await row.getByRole("button", { name: "Удалить" }).click();
      await row.getByRole("button", { name: "Да, удалить" }).click();
      await row.waitFor({ state: "detached" });
      assert.equal(await readProductById(stand.db, created.id), null);
      assert.equal((await stand.db.select().from(schema.productImages).where(eq(schema.productImages.productId, created.id))).length, 0);
      assert.equal((await page.goto(`${app.url}/catalog/${created.slug}`))!.status(), 404);
      assert.equal((await page.goto(`${app.url}/admin/products/${created.id}`))!.status(), 404);
    },
  },
  {
    name: "ошибки проверки и базы не теряют введённое",
    async run(context) {
      const { app, stand, page } = context;
      const before = await total(context);
      const entered = {
        title: "   ", description: "Описание, которое не должно пропасть", price: "1000", oldPrice: "900",
        customSizes: "x".repeat(21),
      };
      const expectKept = async (values: Record<string, string>) => {
        for (const [name, value] of Object.entries(values)) assert.equal(await field(page, name).inputValue(), value, name);
      };
      await signIn(context);
      await page.goto(`${app.url}/admin/products/new`);
      await fill(page, entered);
      await field(page, "gender").selectOption("men");
      await size(page, "M").click();
      await field(page, "isNew").check();
      await submit(page);
      const alert = page.locator('.editor-form [role="alert"]');
      await alert.waitFor();
      for (const text of ["Заполните название", "Старая цена должна быть", "Не больше 40 размеров"]) {
        assert.ok((await alert.textContent())!.includes(text), text);
      }
      await expectKept(entered);
      await expectKept({ gender: "men" });
      assert.equal(await size(page, "M").getAttribute("aria-pressed"), "true");
      assert.ok(await field(page, "isNew").isChecked());
      assert.equal(await total(context), before);
      await expectPath(page, "/admin/products/new");
      await expectNoOverflow(page);

      // Сбой записи: проверка прав проходит, а база отказывает.
      const existing = await addProduct(context, { title: "Товар при сбое базы" });
      await stand.db.execute(sql`create function e2e_fail() returns trigger language plpgsql as $$ begin raise exception 'stand: write disabled'; end $$`);
      await stand.db.execute(sql`create trigger e2e_fail before insert or update or delete on products for each row execute function e2e_fail()`);
      try {
        const fixed = { title: "Товар после сбоя", oldPrice: "1200", customSizes: "54" };
        await fill(page, fixed);
        await submit(page);
        await page.locator('.editor-form [role="alert"]', { hasText: "ошибка базы данных" }).waitFor();
        await expectKept({ ...entered, ...fixed });
        assert.ok(!app.logs().includes(entered.description), "Параметры запроса попали в лог");

        await page.goto(`${app.url}/admin`);
        const row = item(page, "Товар при сбое базы");
        await row.getByRole("button", { name: "Скрыть" }).click();
        await row.locator(".form-error", { hasText: "ошибка базы данных" }).waitFor();
        await row.getByRole("button", { name: "Удалить" }).click();
        const removal = page.waitForResponse((response) => response.request().method() === "POST");
        await row.getByRole("button", { name: "Да, удалить" }).click();
        await (await removal).finished();
        assert.equal((await readProductById(stand.db, existing.id))?.isHidden, false, "Товар изменился при сбое базы");
      } finally {
        await stand.db.execute(sql`drop trigger e2e_fail on products`);
        await stand.db.execute(sql`drop function e2e_fail`);
      }

      // Изменение с ошибкой: база не тронута, ввод на месте.
      await page.goto(`${app.url}/admin/products/${existing.id}`);
      await fill(page, { title: "Новое название", oldPrice: "10" });
      await submit(page);
      await page.locator('.editor-form [role="alert"]', { hasText: "Старая цена должна быть" }).waitFor();
      await expectKept({ title: "Новое название", oldPrice: "10" });
      assert.equal((await readProductById(stand.db, existing.id))!.title, "Товар при сбое базы");
      await fill(page, { oldPrice: "" });
      await submit(page);
      await page.waitForURL(`${app.url}/admin`);
      assert.equal((await readProductById(stand.db, existing.id))!.title, "Новое название");
    },
  },
  {
    name: "несуществующий и нечисловой id дают 404",
    async run(context) {
      const { app, page } = context;
      await signIn(context);
      for (const id of ["999999", "abc", "0", "-1", "1.5", "99999999999"]) {
        const response = await page.goto(`${app.url}/admin/products/${id}`);
        assert.equal(response!.status(), 404, id);
        assert.equal(await page.locator(".editor-form").count(), 0);
      }
    },
  },
  {
    name: "страницы товаров без входа закрыты",
    async run(context) {
      const { app, stand, secret, page } = context;
      const title = "Секретный скрытый товар";
      const created = await addProduct(context, { title, isHidden: true });
      const token = createSessionToken((await findAdminByEmail(stand.db, stand.admin.email))!, secret);
      for (const [path, marker] of [["/admin/products/new", "newProduct"], [`/admin/products/${created.id}`, title], ["/admin", title]]) {
        const anonymous = await fetch(app.url + path, { redirect: "manual" });
        assert.equal(anonymous.status, 307, path);
        assert.equal(anonymous.headers.get("location"), "/login");
        const rsc = await fetch(app.url + path, { headers: { RSC: "1" }, redirect: "manual" });
        assert.ok(!(await rsc.text()).includes(marker), `RSC без входа отдаёт ${path}`);
        const owner = await fetch(app.url + path, { headers: { RSC: "1", cookie: `${sessionCookie}=${token}` } });
        assert.ok((await owner.text()).includes(marker), "Контрольный запрос с входом не вернул страницу");
        await page.goto(app.url + path);
        await expectPath(page, "/login");
      }
      await page.goto(`${app.url}/admin/products/abc`);
      await expectPath(page, "/login");
    },
  },
  {
    name: "прямой POST создания, изменения, скрытия и удаления без входа не меняет базу",
    async run(context) {
      const { app, stand, page } = context;
      await signIn(context);

      await page.goto(`${app.url}/admin/products/new`);
      await fill(page, { title: "Создан прямым запросом", description: "Проверка прав.", price: "700" });
      const create = await capture(page, () => submit(page));
      await expectGuarded(context, create, async () => Boolean(await findByTitle(context, "Создан прямым запросом")), true);

      const target = await addProduct(context, { title: "Цель прямого запроса" });
      const read = () => readProductById(stand.db, target.id);

      await page.goto(`${app.url}/admin/products/${target.id}`);
      await fill(page, { title: "Изменён прямым запросом" });
      const update = await capture(page, () => submit(page));
      await expectGuarded(context, update, async () => (await read())!.title, "Изменён прямым запросом");

      await page.goto(`${app.url}/admin`);
      const hide = await capture(page, () => item(page, "Изменён прямым запросом").getByRole("button", { name: "Скрыть" }).click());
      await expectGuarded(context, hide, async () => (await read())!.isHidden, true);

      await page.goto(`${app.url}/admin`);
      const row = item(page, "Изменён прямым запросом");
      await row.getByRole("button", { name: "Удалить" }).click();
      const remove = await capture(page, () => row.getByRole("button", { name: "Да, удалить" }).click());
      await expectGuarded(context, remove, async () => (await read()) !== null, false);
    },
  },
  {
    name: "управление товарами на кыргызском и с длинным названием",
    async run(context) {
      const { app, page } = context;
      // Слово без пробелов не должно растягивать страницу на телефоне.
      const title = "Оченьдлинноеназваниетоварабезпробелов".repeat(3);
      const created = await addProduct(context, { title, price: "2147483647", oldPrice: "", sizes: ["12345678901234567890"] });
      await signIn(context);
      await page.locator(".language-switcher").selectOption("ky");
      await page.getByRole("link", { name: "Товар кошуу" }).waitFor();
      await item(page, title).getByRole("button", { name: "Жашыруу" }).waitFor();
      await expectNoOverflow(page);
      await page.goto(`${app.url}/admin/products/${created.id}`);
      await page.getByRole("heading", { name: "Товарды өзгөртүү" }).waitFor();
      await page.getByLabel("Аталышы").waitFor();
      await field(page, "oldPrice").fill("1");
      await submit(page);
      await page.locator('.editor-form [role="alert"]', { hasText: "Эски баа бош" }).waitFor();
      await expectNoOverflow(page);
      for (const path of ["/catalog", `/catalog/${created.slug}`, "/"]) {
        await page.goto(app.url + path);
        await expectNoOverflow(page);
      }
    },
  },
  {
    name: "пустой список товаров объясняет, что делать",
    async run(context) {
      const { app, stand, page } = context;
      await signIn(context);
      await stand.db.delete(products);
      try {
        await page.goto(`${app.url}/admin`);
        await page.getByText("Товаров пока нет. Добавьте первый.").waitFor();
        await page.getByRole("link", { name: "Добавить товар" }).waitFor();
        await expectNoOverflow(page);
      } finally {
        await seed(stand.db);
      }
    },
  },
  {
    name: "просмотр черновиков работает с обновлённой формой",
    async run(context) {
      const { app, page } = context;
      const before = await total(context);
      await page.goto(`${app.url}/studio-preview`);
      await fill(page, { title: "   ", description: "Черновик", price: "500" });
      await submit(page);
      await page.locator('.editor-form [role="alert"]', { hasText: "Заполните название" }).waitFor();
      await fill(page, { title: "Черновой товар" });
      await size(page, "S").click();
      await submit(page);
      await page.locator(".draft-list", { hasText: "Черновой товар" }).waitFor();
      assert.equal(await field(page, "title").inputValue(), "");
      await page.locator(".draft-list").getByRole("button", { name: "Изменить" }).click();
      assert.equal(await size(page, "S").getAttribute("aria-pressed"), "true");
      assert.equal(await total(context), before);
    },
  },
];
