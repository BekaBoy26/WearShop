// Разбор и проверка контактов магазина. Без Next, чтобы тестировать отдельно.
export const settingsFields = ["whatsapp", "instagram", "telegram", "mapUrl"] as const;
export const settingsLimits = { phone: 40, link: 1000 };

export type SettingsField = (typeof settingsFields)[number];
// То, что пришло из формы, как есть.
export type SettingsDraft = Record<SettingsField, string>;
// null — контакт не показывается.
export type SettingsValues = Record<SettingsField, string | null>;

export function readSettingsForm(data: FormData): SettingsDraft {
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  return { whatsapp: text("whatsapp"), instagram: text("instagram"), telegram: text("telegram"), mapUrl: text("mapUrl") };
}

export function toSettingsDraft(values: Partial<SettingsValues> | null): SettingsDraft {
  return {
    whatsapp: values?.whatsapp ?? "", instagram: values?.instagram ?? "",
    telegram: values?.telegram ?? "", mapUrl: values?.mapUrl ?? "",
  };
}

// Международный номер хранится как + и цифры. Местный вида 0555123456 считается киргизским.
function parsePhone(text: string) {
  if (text.length > settingsLimits.phone) return null;
  const compact = text.replace(/[\s()-]/g, "");
  if (/^0\d{9}$/.test(compact)) return `+996${compact.slice(1)}`;
  const digits = /^\+?([1-9]\d{9,14})$/.exec(compact)?.[1];
  return digits ? `+${digits}` : null;
}

// Только https без логина и порта в адресе.
function parseHttps(text: string) {
  if (!/^https:\/\//i.test(text)) return null;
  try {
    const url = new URL(text);
    const plain = !url.username && !url.password && !url.port;
    return plain && url.href.length <= settingsLimits.link ? url : null;
  } catch {
    return null;
  }
}

// Полная ссылка на профиль или имя, из которого она собирается.
function parseProfile(text: string, hosts: string[], name: RegExp, base: string) {
  const username = text.replace(/^@/, "");
  if (name.test(username)) return base + username;
  const url = parseHttps(text);
  return url && url.pathname !== "/" && hosts.includes(url.hostname.replace(/^www\./, "")) ? url.href : null;
}

const mapDomains = ["2gis.kg", "2gis.ru", "2gis.com"];

function parseMap(text: string) {
  const url = parseHttps(text);
  if (!url) return null;
  const { hostname, pathname } = url;
  const twoGis = mapDomains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
  const google = hostname === "maps.google.com" || hostname === "maps.app.goo.gl"
    || (hostname.replace(/^www\./, "") === "google.com" && /^\/maps(\/|$)/.test(pathname));
  return twoGis || google ? url.href : null;
}

const parsers: Record<SettingsField, (text: string) => string | null> = {
  whatsapp: parsePhone,
  instagram: (text) => parseProfile(text, ["instagram.com"], /^(?!\.+$)[A-Za-z0-9._]{1,30}$/, "https://instagram.com/"),
  telegram: (text) => parseProfile(text, ["t.me", "telegram.me"], /^[A-Za-z0-9_]{4,32}$/, "https://t.me/"),
  mapUrl: parseMap,
};

export function validateSettings(draft: SettingsDraft): { values: SettingsValues } | { errors: SettingsField[] } {
  const values: SettingsValues = { whatsapp: null, instagram: null, telegram: null, mapUrl: null };
  const errors: SettingsField[] = [];
  for (const field of settingsFields) {
    const text = draft[field].trim();
    values[field] = text ? parsers[field](text) : null;
    if (text && !values[field]) errors.push(field);
  }
  return errors.length ? { errors } : { values };
}

function safeWebUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

// Ссылки для витрины. В базе может лежать непроверенное значение: опасное не выводится.
export function contactLinks(store: Partial<SettingsValues> | null) {
  const phone = store?.whatsapp?.replace(/\D/g, "");
  return {
    whatsapp: phone ? `https://wa.me/${phone}` : null,
    instagram: safeWebUrl(store?.instagram),
    telegram: safeWebUrl(store?.telegram),
    mapUrl: safeWebUrl(store?.mapUrl),
  };
}
