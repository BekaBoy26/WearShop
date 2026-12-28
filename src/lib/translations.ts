export const translations = {
  ru: {
    home: "Главная", catalog: "Каталог", contacts: "Контакты", navigation: "Основная навигация",
    homeLabel: "WearShop, главная", language: "Язык", footer: "Семейный магазин одежды и обуви · Бишкек",
    city: "Бишкек", hero: "Одежда для всей семьи",
    intro: "Одежда, обувь и аксессуары на каждый день. Выберите товар и закажите в WhatsApp.",
    browse: "Смотреть каталог", newItems: "Новинки", allCatalog: "Весь каталог", saleItems: "Со скидкой",
    about: "О магазине", aboutText: "WearShop — семейный магазин одежды, обуви и аксессуаров в Бишкеке.",
    map: "Мы на карте", contactsSoon: "Контакты магазина скоро появятся здесь.",
  },
  ky: {
    home: "Башкы бет", catalog: "Каталог", contacts: "Байланыш", navigation: "Негизги багыттоо",
    homeLabel: "WearShop, башкы бет", language: "Тил", footer: "Үй-бүлөлүк кийим жана бут кийим дүкөнү · Бишкек",
    city: "Бишкек", hero: "Бүт үй-бүлөгө кийим",
    intro: "Күнүмдүк кийим, бут кийим жана аксессуарлар. Товар тандап, WhatsApp аркылуу буйрутма бериңиз.",
    browse: "Каталогду көрүү", newItems: "Жаңылыктар", allCatalog: "Толук каталог", saleItems: "Арзандатуу менен",
    about: "Дүкөн жөнүндө", aboutText: "WearShop — Бишкектеги үй-бүлөлүк кийим, бут кийим жана аксессуарлар дүкөнү.",
    map: "Картадан көрүү", contactsSoon: "Дүкөндүн байланыштары жакында пайда болот.",
  },
};
export type Language = keyof typeof translations;
export type TranslationKey = keyof typeof translations.ru;
