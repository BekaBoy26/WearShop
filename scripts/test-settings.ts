import { strict as assert } from "node:assert";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/db/schema";
import { readSettings, saveSettings } from "../src/db/settings";
import {
  contactLinks, readSettingsForm, settingsLimits, toSettingsDraft, validateSettings, type SettingsDraft, type SettingsField,
} from "../src/lib/settings-input";

const empty = toSettingsDraft(null);
const value = (field: SettingsField, input: string) => {
  const result = validateSettings({ ...empty, [field]: input });
  assert.ok("values" in result, `${field}: отвергнуто ${input}`);
  return result.values[field];
};
const rejected = (field: SettingsField, inputs: string[]) => {
  for (const input of inputs) {
    const result = validateSettings({ ...empty, [field]: input });
    assert.deepEqual("errors" in result && result.errors, [field], `${field}: принято ${input}`);
  }
};

// Пустые поля и пробелы — контакт не показывается.
assert.deepEqual(validateSettings(empty), { values: { whatsapp: null, instagram: null, telegram: null, mapUrl: null } });
assert.equal(value("whatsapp", "  \t "), null);

for (const input of ["+996 555 123 456", "996555123456", "+996(555)12-34-56", " +996-555-123-456 ", "0555123456", "0 (555) 12-34-56", "+996\u00a0555\u00a0123\u00a0456"]) {
  assert.equal(value("whatsapp", input), "+996555123456", input);
}
assert.equal(value("whatsapp", "+7 (912) 345-67-89"), "+79123456789");
// Ноль местной записи после кода страны отбрасывается.
for (const input of ["+996 (0) 555 123 456", "996 0555 123456", "+9960555123456"]) assert.equal(value("whatsapp", input), "+996555123456", input);
assert.equal(value("whatsapp", "1".repeat(10)), `+${"1".repeat(10)}`);
assert.equal(value("whatsapp", "1".repeat(15)), `+${"1".repeat(15)}`);
rejected("whatsapp", [
  "123", "1".repeat(9), "1".repeat(16), "055512345", "05551234567", "+0555123456", "00996555123456", "555 123",
  "+996 555 123 45", "+996 555 123 4567", "996 5551 234 567", "+996 (0) 555 123 45", "+996 00 555 123 456",
  "++996555123456", "996+555123456", "+996 555 123 456 доб. 1", "abc", "+996.555.123.456", "javascript:alert(1)",
  `+996555123456${" ".repeat(settingsLimits.phone)}x`,
]);

assert.equal(value("instagram", "@wear.shop_kg"), "https://instagram.com/wear.shop_kg");
assert.equal(value("instagram", " wearshop "), "https://instagram.com/wearshop");
assert.equal(value("instagram", "https://instagram.com/wearshop"), "https://instagram.com/wearshop");
assert.equal(value("instagram", "HTTPS://WWW.Instagram.com/wearshop/?igsh=abc"), "https://www.instagram.com/wearshop/?igsh=abc");
assert.equal(value("telegram", "@wearshop_kg"), "https://t.me/wearshop_kg");
assert.equal(value("telegram", "shop"), "https://t.me/shop");
assert.equal(value("telegram", "https://t.me/+AbCd_123"), "https://t.me/+AbCd_123");
assert.equal(value("telegram", "https://telegram.me/wearshop"), "https://telegram.me/wearshop");

// Ссылку на знакомый сайт можно вставить без https://.
assert.equal(value("instagram", "instagram.com/wearshop"), "https://instagram.com/wearshop");
assert.equal(value("instagram", " WWW.Instagram.com/wear.shop "), "https://www.instagram.com/wear.shop");
assert.equal(value("telegram", "t.me/wearshop_kg"), "https://t.me/wearshop_kg");
assert.equal(value("telegram", "telegram.me/wearshop"), "https://telegram.me/wearshop");
for (const url of ["2gis.kg/bishkek/firm/1", "go.2gis.com/abc12", "2gis.ru/moscow", "m.2gis.kg/bishkek"]) {
  assert.equal(value("mapUrl", url), `https://${url}`);
}

const dangerous = [
  "javascript:alert(1)", "JavaScript://instagram.com/%0Aalert(1)", "data:text/html,<script>alert(1)</script>", "//evil.com/shop",
];
rejected("instagram", [
  ...dangerous, "http://instagram.com/wearshop", "https://instagram.com", "https://instagram.com/", "https://evil.com/wearshop",
  "https://instagram.com.evil.com/wearshop", "https://evil-instagram.com/wearshop", "https://instagram.com@evil.com/wearshop",
  "https://user@instagram.com/wearshop", "https://instagram.com:8443/wearshop", "https://t.me/wearshop",
  "instagram.com/", "evil.com/wearshop", "instagram.com.evil.com/wearshop", "instagram.com@evil.com/wearshop", "instagram.com:8443/wearshop", "t.me/wearshop",
  "wear shop", "@", "..", "@@wearshop", "a".repeat(31), "https:instagram.com/wearshop",
]);
rejected("telegram", [...dangerous, "http://t.me/wearshop", "https://t.me", "https://evil.me/wearshop", "https://instagram.com/wearshop", "abc", "wear.shop", "a".repeat(33), "t.me/", "t.me.evil.com/wearshop", "instagram.com/wearshop", "t.me@evil.com/wearshop"]);

for (const url of [
  "https://2gis.kg/bishkek/firm/70000001012345678", "https://2gis.ru/moscow/geo/1", "https://2gis.com/x", "https://go.2gis.com/abc12",
  "https://m.2gis.kg/bishkek", "https://google.com/maps/place/x", "https://www.google.com/maps?q=42.87,74.59", "https://maps.google.com/?q=1",
  "https://maps.app.goo.gl/AbC123",
]) assert.equal(value("mapUrl", url), url);
// Кириллица в адресе кодируется, повторное сохранение даёт то же самое.
const encoded = value("mapUrl", "https://2gis.kg/bishkek/search/одежда")!;
assert.equal(value("mapUrl", encoded), encoded);
const longest = `https://2gis.kg/${"a".repeat(settingsLimits.link - "https://2gis.kg/".length)}`;
assert.equal(value("mapUrl", longest), longest);
rejected("mapUrl", [
  ...dangerous, "http://2gis.kg/bishkek", "evil.com/2gis.kg", "2gis.kg.evil.com/x", "not2gis.kg/x", "2gis.kg@evil.com/x", "2gis.kg:8443/x", "google.com/maps/place/x", "https://evil.com/maps", "https://2gis.kg.evil.com/", "https://not2gis.kg/",
  "https://2gis.kg@evil.com/", "https://evil.com/?u=https://2gis.kg", "https://google.com/search?q=maps", "https://google.com/mapsfake",
  "https://google.com/maps/../url?q=https://evil.com", "https://goo.gl/abc", "https://docs.google.com/maps", "ссылка", `${longest}a`,
]);

// Ошибки всех полей приходят разом, в порядке формы.
assert.deepEqual(validateSettings({ whatsapp: "1", instagram: "a b", telegram: "a b", mapUrl: "a b" }), {
  errors: ["whatsapp", "instagram", "telegram", "mapUrl"],
});

const form = new FormData();
form.append("whatsapp", "+996");
form.append("instagram", new Blob(["x"]));
assert.deepEqual(readSettingsForm(form), { ...empty, whatsapp: "+996" });

// Непроверенное значение из базы не превращается в опасную ссылку.
const none = { whatsapp: null, instagram: null, telegram: null, mapUrl: null };
assert.deepEqual(contactLinks(null), none);
assert.deepEqual(contactLinks({ whatsapp: "нет номера", instagram: "javascript:alert(1)", telegram: "data:text/html,x", mapUrl: "/admin" }), none);
assert.deepEqual(contactLinks({ whatsapp: "+996 (555) 123-456", instagram: " JAVASCRIPT:alert(1)", telegram: "@shop", mapUrl: "http://2gis.kg/x" }), {
  whatsapp: "https://wa.me/996555123456", instagram: null, telegram: null, mapUrl: "http://2gis.kg/x",
});

const client = new PGlite();
try {
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  const rows = () => db.select().from(schema.settings);
  const save = async (draft: Partial<SettingsDraft>) => {
    const result = validateSettings({ ...empty, ...draft });
    assert.ok("values" in result);
    await saveSettings(db, result.values);
  };

  // Строки настроек ещё нет.
  assert.equal(await readSettings(db), null);
  await save({ whatsapp: "0555123456", instagram: "@wearshop" });
  const created = { id: 1, whatsapp: "+996555123456", instagram: "https://instagram.com/wearshop", telegram: null, mapUrl: null };
  assert.deepEqual(await rows(), [created]);
  assert.deepEqual(await readSettings(db), created);

  await save({ telegram: "wearshop", mapUrl: "https://go.2gis.com/abc" });
  assert.deepEqual(await rows(), [
    { id: 1, whatsapp: null, instagram: null, telegram: "https://t.me/wearshop", mapUrl: "https://go.2gis.com/abc" },
  ]);

  // Очистка всех полей оставляет строку с null.
  await save({});
  assert.deepEqual(await rows(), [{ id: 1, ...none }]);
  console.log("Настройки магазина проверены");
} finally {
  await client.close();
}
