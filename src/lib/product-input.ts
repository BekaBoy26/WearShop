// Разбор и проверка формы товара. Без Next, чтобы тестировать отдельно.
export const categories = ["clothing", "shoes", "accessories"] as const;
export const genders = ["men", "women", "kids"] as const;
export const productLimits = { title: 120, description: 2000, price: 2147483647, sizes: 40, sizeLength: 20 };

// То, что пришло из формы, как есть.
export type ProductDraft = {
  title: string;
  description: string;
  price: string;
  oldPrice: string;
  category: string;
  gender: string;
  sizes: string[];
  isNew: boolean;
  isHidden: boolean;
};

export type ProductValues = {
  title: string;
  description: string;
  price: number;
  oldPrice: number | null;
  category: (typeof categories)[number];
  gender: (typeof genders)[number];
  sizes: string[];
  isNew: boolean;
  isHidden: boolean;
};

export type ProductError = "title" | "description" | "price" | "oldPrice" | "category" | "gender" | "sizes";

export const emptyProductDraft: ProductDraft = {
  title: "", description: "", price: "", oldPrice: "",
  category: "clothing", gender: "women", sizes: [], isNew: false, isHidden: false,
};

export function readProductForm(data: FormData): ProductDraft {
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    title: text("title"),
    description: text("description"),
    price: text("price"),
    oldPrice: text("oldPrice"),
    category: text("category"),
    gender: text("gender"),
    sizes: [...data.getAll("sizes").filter((size) => typeof size === "string"), ...text("customSizes").split(",")],
    isNew: data.has("isNew"),
    isHidden: data.has("isHidden"),
  };
}

// Только целое число сом: без дробей, знаков и экспоненты.
function parsePrice(value: string) {
  const text = value.trim();
  const price = /^\d+$/.test(text) ? Number(text) : 0;
  return price >= 1 && price <= productLimits.price ? price : null;
}

export function validateProduct(draft: ProductDraft): { values: ProductValues } | { errors: ProductError[] } {
  const errors: ProductError[] = [];
  const title = draft.title.replace(/\s+/g, " ").trim();
  const description = draft.description.replace(/\r\n?/g, "\n").trim();
  const price = parsePrice(draft.price);
  const oldPrice = draft.oldPrice.trim() ? parsePrice(draft.oldPrice) : null;
  const category = categories.find((value) => value === draft.category);
  const gender = genders.find((value) => value === draft.gender);
  const sizes = [...new Set(draft.sizes.map((size) => size.trim()).filter(Boolean))];

  if (!title || title.length > productLimits.title) errors.push("title");
  if (!description || description.length > productLimits.description) errors.push("description");
  if (price === null) errors.push("price");
  if (draft.oldPrice.trim() && (oldPrice === null || (price !== null && oldPrice <= price))) errors.push("oldPrice");
  if (!category) errors.push("category");
  if (!gender) errors.push("gender");
  if (sizes.length > productLimits.sizes || sizes.some((size) => size.length > productLimits.sizeLength)) errors.push("sizes");

  if (errors.length) return { errors };
  return {
    values: {
      title, description, price: price!, oldPrice, category: category!, gender: gender!, sizes,
      isNew: draft.isNew, isHidden: draft.isHidden,
    },
  };
}

export function parseProductId(value: unknown): number | null {
  const id = typeof value === "number" ? value : typeof value === "string" && /^[1-9]\d*$/.test(value) ? Number(value) : 0;
  return Number.isInteger(id) && id > 0 && id <= productLimits.price ? id : null;
}

// Русские и кыргызские буквы в латиницу.
const letters: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
  н: "n", ң: "ng", о: "o", ө: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ү: "u", ф: "f", х: "h", ц: "ts",
  ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

export function slugify(title: string) {
  // NFC, чтобы «й» и «ё» из двух знаков тоже нашлись в таблице.
  const latin = Array.from(title.normalize("NFC").toLowerCase(), (char) => letters[char] ?? char).join("");
  const slug = latin.normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 60).replace(/-+$/, "");
  return slug || "product";
}
