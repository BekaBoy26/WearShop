import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { findAdminByEmail, upsertAdmin } from "../../src/db/admins";
import { createSessionToken, sessionCookie, sessionSeconds } from "../../src/lib/session-token";
import { expectNoOverflow, expectPath, signIn, submitLogin, type Context, type Scenario } from "./context";

// Путь и то, что есть в RSC только у страницы админки: товар из списка или ключ текста.
const markers = { "/admin": "Льняная рубашка", "/admin/products/new": "newProduct", "/admin/settings": "adminSettingsSoon" };
const closed = Object.keys(markers);
const invalidText = "Неверный email или пароль.";
const noDatabaseText = "База данных недоступна. Проверьте настройки сервера.";
const noSecretText = "Вход не настроен на сервере. Проверьте настройки сервера.";

async function validToken({ stand, secret }: Context, now?: number) {
  return createSessionToken((await findAdminByEmail(stand.db, stand.admin.email))!, secret, now);
}

async function session({ browser }: Context) {
  return (await browser.cookies()).find((cookie) => cookie.name === sessionCookie);
}

async function setSession({ browser }: Context, value: string) {
  await browser.addCookies([{ name: sessionCookie, value, domain: "localhost", path: "/", httpOnly: true, secure: true }]);
}

// Только асинхронно: стенд отвечает из этого же процесса.
function createAdmin({ stand }: Context, email: string, password: string) {
  return promisify(execFile)(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/create-admin.ts"], {
    timeout: 30_000,
    env: {
      ...process.env, DATABASE_URL: stand.databaseUrl, NEON_HTTP_ENDPOINT: stand.endpoint,
      ADMIN_EMAIL: email, ADMIN_PASSWORD: password,
    },
  });
}

export const authScenarios: Scenario[] = [
  {
    name: "без входа /admin закрыт",
    async run(context) {
      const { app, page } = context;
      const token = await validToken(context);
      for (const [path, marker] of Object.entries(markers)) {
        const response = await fetch(app.url + path, { redirect: "manual" });
        assert.equal(response.status, 307);
        assert.equal(response.headers.get("location"), "/login");
        const anonymous = await fetch(app.url + path, { headers: { RSC: "1" }, redirect: "manual" });
        assert.ok(!(await anonymous.text()).includes(marker), `RSC без входа отдаёт ${path}`);
        const owner = await fetch(app.url + path, { headers: { RSC: "1", cookie: `${sessionCookie}=${token}` } });
        assert.ok((await owner.text()).includes(marker), "Контрольный запрос с входом не вернул страницу");
        await page.goto(app.url + path);
        await expectPath(page, "/login");
      }
      await expectNoOverflow(page);
      assert.match((await page.locator('meta[name="robots"]').getAttribute("content"))!, /noindex/);
    },
  },
  {
    name: "неверный пароль и неизвестный email дают одну ошибку",
    async run(context) {
      const { app, stand, page } = context;
      for (const email of [stand.admin.email, "nobody@example.test"]) {
        await page.goto(`${app.url}/login`);
        await submitLogin(page, email, "wrong-password-value");
        await page.locator(".form-error").waitFor();
        assert.equal(await page.locator(".form-error").textContent(), invalidText);
        assert.equal(await page.locator('input[name="email"]').inputValue(), email);
        await expectPath(page, "/login");
        assert.equal(await session(context), undefined);
      }
      await expectNoOverflow(page);
    },
  },
  {
    name: "верный пароль открывает админку",
    async run(context) {
      const { app, stand, page } = context;
      await signIn(context, { email: stand.admin.email.toUpperCase(), password: stand.admin.password });
      assert.equal(await page.locator("h1").textContent(), "Товары");
      await expectNoOverflow(page);

      const cookie = (await session(context))!;
      assert.equal(cookie.httpOnly, true);
      assert.equal(cookie.secure, true);
      assert.equal(cookie.sameSite, "Lax");
      assert.equal(cookie.path, "/");
      assert.ok(Math.abs(cookie.expires - Date.now() / 1000 - sessionSeconds) < 120, "Срок cookie не 7 дней");

      await page.getByRole("link", { name: "Настройки" }).click();
      await page.waitForURL(`${app.url}/admin/settings`);
      await page.locator("h1", { hasText: "Настройки" }).waitFor();
      await expectNoOverflow(page);
      await page.reload();
      await expectPath(page, "/admin/settings");

      await page.goto(`${app.url}/login`);
      await expectPath(page, "/admin");
    },
  },
  {
    name: "выход закрывает доступ",
    async run(context) {
      const { app, page } = context;
      await signIn(context);
      await page.getByRole("button", { name: "Выйти" }).click();
      await page.waitForURL(`${app.url}/login`);
      assert.equal(await session(context), undefined);
      for (const path of closed) {
        await page.goto(app.url + path);
        await expectPath(page, "/login");
      }
    },
  },
  {
    name: "подделанная и просроченная cookie не пускают",
    async run(context) {
      const { app, page } = context;
      const token = await validToken(context);
      const [id, expires, print, signature] = token.split(".");
      const admin = (await findAdminByEmail(context.stand.db, context.stand.admin.email))!;
      const forged = [
        "garbage",
        `${id}.${Number(expires) + 1}.${print}.${signature}`,
        `${id}.${expires}.${print}.${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`,
        createSessionToken(admin, "another-secret-that-is-long-enough-123"),
        await validToken(context, Date.now() - (sessionSeconds + 60) * 1000),
      ];
      for (const value of forged) {
        await setSession(context, value);
        await page.goto(`${app.url}/admin`);
        await expectPath(page, "/login");
      }
      await setSession(context, token);
      await page.goto(`${app.url}/admin`);
      await expectPath(page, "/admin");
    },
  },
  {
    name: "смена пароля гасит сессию",
    async run(context) {
      const { app, stand, page } = context;
      const email = "second@example.test";
      await upsertAdmin(stand.db, email, "first-test-password");
      await signIn(context, { email, password: "first-test-password" });
      await upsertAdmin(stand.db, email, "second-test-password");
      await page.goto(`${app.url}/admin`);
      await expectPath(page, "/login");
      await signIn(context, { email, password: "second-test-password" });
    },
  },
  {
    name: "прямой POST действия выхода без cookie не проходит проверку",
    async run(context) {
      const { app, page } = context;
      await signIn(context);
      const pending = page.waitForRequest((request) => request.method() === "POST" && "next-action" in request.headers());
      await page.getByRole("button", { name: "Выйти" }).click();
      const request = await pending;
      await page.waitForURL(`${app.url}/login`);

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
        assert.ok(!response.headers.getSetCookie().some((value) => value.startsWith(`${sessionCookie}=`)),
          "Действие выполнилось без входа");
      }
      // Контроль: тот же запрос с настоящей cookie выполняется и удаляет её.
      const owner = await replay(await validToken(context));
      assert.ok(owner.headers.getSetCookie().some((value) => value.startsWith(`${sessionCookie}=;`)));
    },
  },
  {
    name: "вход и админка на кыргызском",
    async run(context) {
      const { app, stand, page } = context;
      await page.goto(`${app.url}/login`);
      await page.locator(".language-switcher").selectOption("ky");
      await page.locator("h1", { hasText: "Ээсинин кириши" }).waitFor();
      await submitLogin(page, stand.admin.email, "wrong-password-value");
      await page.locator(".form-error", { hasText: "Электрондук почта же сырсөз туура эмес." }).waitFor();
      await expectNoOverflow(page);
      await submitLogin(page, stand.admin.email, stand.admin.password);
      await page.waitForURL(`${app.url}/admin`);
      await page.locator("h1", { hasText: "Товарлар" }).waitFor();
      await page.getByRole("button", { name: "Чыгуу" }).waitFor();
      await expectNoOverflow(page);
    },
  },
  {
    name: "недоступная база даёт понятное сообщение, а не 500",
    async run(context) {
      const { app, stand, page } = context;
      const token = await validToken(context);
      stand.setOffline(true);
      try {
        await page.goto(`${app.url}/login`);
        await submitLogin(page, stand.admin.email, stand.admin.password);
        await page.locator(".form-error", { hasText: noDatabaseText }).waitFor();
        await setSession(context, token);
        const response = await page.goto(`${app.url}/admin`);
        assert.equal(response!.status(), 200);
        await expectPath(page, "/login");
      } finally {
        stand.setOffline(false);
      }
    },
  },
  {
    name: "без настроек сервера вход закрыт с сообщением",
    async run(context) {
      const { stand, page } = context;
      const cases: { env: Record<string, string>; text: string }[] = [
        { env: { DATABASE_URL: "" }, text: noDatabaseText },
        { env: { SESSION_SECRET: "too-short" }, text: noSecretText },
      ];
      for (const { env, text } of cases) {
        const app = await context.startApp(env);
        try {
          await setSession(context, await validToken(context));
          const response = await page.goto(`${app.url}/admin`);
          assert.equal(response!.status(), 200);
          await expectPath(page, "/login");
          await page.locator(".form-error", { hasText: text }).waitFor();
          await submitLogin(page, stand.admin.email, stand.admin.password);
          await page.locator('.login-card button[type="submit"]:enabled').waitFor();
          await expectPath(page, "/login");
          assert.equal(await page.locator(".form-error").textContent(), text);
        } finally {
          app.stop();
        }
      }
    },
  },
  {
    name: "admin:create создаёт владельца и меняет пароль, не печатая его",
    async run(context) {
      const email = "created@example.test";
      for (const password of ["created-test-password", "changed-test-password"]) {
        const { stdout, stderr } = await createAdmin(context, ` ${email.toUpperCase()} `, password);
        assert.ok(!`${stdout}${stderr}`.includes(password));
        await context.browser.clearCookies();
        await signIn(context, { email, password });
      }
      const failure = async (password: string) => {
        const error = await createAdmin(context, email, password).then(() => null, (reason) => reason);
        assert.ok(error, "Команда должна завершиться с ошибкой");
        const output = `${error.stdout}${error.stderr}`;
        assert.ok(!output.includes(password) && !output.includes("scrypt$"), "Пароль или хэш в выводе");
        return output;
      };
      assert.match(await failure("short-pass1"), /не короче 12/);
      context.stand.setOffline(true);
      try {
        assert.match(await failure("offline-test-password"), /Не удалось записать админа/);
      } finally {
        context.stand.setOffline(false);
      }
    },
  },
];
