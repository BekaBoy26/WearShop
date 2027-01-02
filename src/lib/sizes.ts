// Стандартная размерная сетка для категории и пола. У аксессуаров её нет.
export function standardSizes(category: string, gender: string): string[] {
  if (category === "clothing") {
    return gender === "kids" ? ["98", "104", "110", "116", "122", "128", "134", "140"] : ["XS", "S", "M", "L", "XL", "XXL"];
  }
  if (category === "shoes") return Array.from({ length: 20 }, (_, index) => String(index + (gender === "kids" ? 24 : 35)));
  return [];
}
