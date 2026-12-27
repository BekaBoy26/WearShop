export function whatsappOrderUrl(phone: string, title: string, size: string, price: number, productUrl: string) {
  const number = phone.replace(/\D/g, "");
  if (!number || !size) return null;
  const message = `Здравствуйте! Хочу заказать ${title}. Размер: ${size}. Цена: ${new Intl.NumberFormat("ru-RU").format(price)} сом. ${productUrl}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
