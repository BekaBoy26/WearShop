import type { Language } from "./translations";

export function whatsappOrderUrl(phone: string, title: string, size: string, price: number, productUrl: string, language: Language = "ru") {
  const number = phone.replace(/\D/g, "");
  if (!number || !size) return null;
  const formattedPrice = new Intl.NumberFormat("ru-RU").format(price);
  const message = language === "ky"
    ? `Саламатсызбы! ${title} товарын алгым келет. Өлчөмү: ${size}. Баасы: ${formattedPrice} сом. ${productUrl}`
    : `Здравствуйте! Хочу заказать ${title}. Размер: ${size}. Цена: ${formattedPrice} сом. ${productUrl}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
