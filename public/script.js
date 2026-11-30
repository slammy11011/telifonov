"use strict";

const CBR_URL = "https://www.cbr-xml-daily.ru/daily_json.js";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LANGUAGE_KEY = "language";
const LANGUAGE_CONFIG = {
  ru: { locale: "ru-RU", currency: "RUB", label: "Русский" },
  en: { locale: "en-US", currency: "USD", label: "English" },
  pl: { locale: "pl-PL", currency: "PLN", label: "Polski" },
};
let currencyRates = { RUB: 1, USD: 90, EUR: 100, PLN: 22 };

const translations = {
  ru: {
    home: "Главная", catalog: "Каталог", product: "Товар", cart: "Корзина",
    contacts: "Контакты", profile: "Профиль", login: "Войти", logout: "Выйти",
    register: "Регистрация", footer: "© 2026 Телифонов. Учебный проект, цены ориентировочные.",
    loadingCatalog: "Загрузка каталога…", foundModels: "Найдено моделей",
    feedbackNotSent: "Форма демонстрационная: сообщение не отправлено и не сохранено.",
    currencyFallback: "Не удалось получить актуальные курсы валют. Отображаются ориентировочные значения.",
  },
  en: {
    home: "Home", catalog: "Catalog", product: "Product", cart: "Cart",
    contacts: "Contacts", profile: "Profile", login: "Sign in", logout: "Sign out",
    register: "Registration", footer: "© 2026 Telifonov. Educational project, indicative prices.",
    loadingCatalog: "Loading catalog…", foundModels: "Models found",
    feedbackNotSent: "This is a demo form: your message was not sent or saved.",
    currencyFallback: "Could not load current exchange rates. Indicative rates are shown.",
  },
  pl: {
    home: "Strona główna", catalog: "Katalog", product: "Produkt", cart: "Koszyk",
    contacts: "Kontakt", profile: "Profil", login: "Zaloguj się", logout: "Wyloguj się",
    register: "Rejestracja", footer: "© 2026 Telifonov. Projekt edukacyjny, ceny orientacyjne.",
    loadingCatalog: "Ładowanie katalogu…", foundModels: "Znaleziono modeli",
    feedbackNotSent: "To formularz demonstracyjny: wiadomość nie została wysłana ani zapisana.",
    currencyFallback: "Nie udało się pobrać aktualnych kursów walut. Wyświetlane są orientacyjne wartości.",
  },
};

const pageTranslations = {
  "Телифонов": { en: "Telifonov", pl: "Telifonow" },
  "Главная": { en: "Home", pl: "Strona główna" },
  "Каталог": { en: "Catalog", pl: "Katalog" },
  "Товар": { en: "Product", pl: "Produkt" },
  "Корзина": { en: "Cart", pl: "Koszyk" },
  "Контакты": { en: "Contacts", pl: "Kontakt" },
  "Профиль": { en: "Profile", pl: "Profil" },
  "Войти": { en: "Sign in", pl: "Zaloguj się" },
  "Регистрация": { en: "Registration", pl: "Rejestracja" },
  "Каталог смартфонов": { en: "Smartphone catalog", pl: "Katalog smartfonów" },
  "Открыть каталог": { en: "Open catalog", pl: "Otwórz katalog" },
  "Популярные модели": { en: "Popular models", pl: "Popularne modele" },
  "Все модели в каталоге": { en: "All models in catalog", pl: "Wszystkie modele w katalogu" },
  "Подбор": { en: "Filters", pl: "Filtrowanie" },
  "Поиск по названию": { en: "Search by name", pl: "Szukaj po nazwie" },
  "Производитель": { en: "Manufacturer", pl: "Producent" },
  "Все": { en: "All", pl: "Wszystkie" },
  "Цена, ₽": { en: "Price", pl: "Cena" },
  "Память": { en: "Storage", pl: "Pamięć" },
  "Оперативная память": { en: "RAM", pl: "Pamięć RAM" },
  "Диагональ экрана": { en: "Screen size", pl: "Przekątna ekranu" },
  "Любая": { en: "Any", pl: "Dowolna" },
  "Сортировка": { en: "Sorting", pl: "Sortowanie" },
  "Сначала дешёвые": { en: "Lowest price", pl: "Najtańsze" },
  "Сначала дорогие": { en: "Highest price", pl: "Najdroższe" },
  "По названию": { en: "By name", pl: "Po nazwie" },
  "Показать": { en: "Show", pl: "Pokaż" },
  "Сбросить": { en: "Reset", pl: "Zresetuj" },
  "Подробнее": { en: "Details", pl: "Szczegóły" },
  "В корзину": { en: "Add to cart", pl: "Do koszyka" },
  "Корзина": { en: "Cart", pl: "Koszyk" },
  "Характеристики": { en: "Specifications", pl: "Specyfikacja" },
  "Назад в каталог": { en: "Back to catalog", pl: "Powrót do katalogu" },
  "Итого": { en: "Total", pl: "Razem" },
  "Товаров": { en: "Items", pl: "Towary" },
  "Оформить заказ": { en: "Place order", pl: "Złóż zamówienie" },
  "Мои данные": { en: "My details", pl: "Moje dane" },
  "Имя": { en: "Name", pl: "Imię" },
  "Почта": { en: "Email", pl: "E-mail" },
  "Мои заказы": { en: "My orders", pl: "Moje zamówienia" },
  "Контакты": { en: "Contacts", pl: "Kontakt" },
  "Как нас найти": { en: "How to find us", pl: "Jak nas znaleźć" },
  "Напишите нам": { en: "Write to us", pl: "Napisz do nas" },
  "Адрес": { en: "Address", pl: "Adres" },
  "Телефон": { en: "Phone", pl: "Telefon" },
  "Режим работы": { en: "Opening hours", pl: "Godziny pracy" },
  "Сообщение": { en: "Message", pl: "Wiadomość" },
  "Отправить": { en: "Send", pl: "Wyślij" },
};

/* ---------- Общие функции ---------- */

function getLanguage() {
  const saved = localStorage.getItem(LANGUAGE_KEY);
  return LANGUAGE_CONFIG[saved] ? saved : "ru";
}

function formatRub(value) {
  const language = getLanguage();
  const config = LANGUAGE_CONFIG[language];
  const converted = config.currency === "RUB" ? value : value / currencyRates[config.currency];
  return new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: config.currency,
    maximumFractionDigits: config.currency === "RUB" ? 0 : 2,
  }).format(converted);
}

function applyLanguage(language) {
  if (!LANGUAGE_CONFIG[language]) return;
  localStorage.setItem(LANGUAGE_KEY, language);
  document.documentElement.lang = language;
  const t = translations[language];
  const navMap = [t.home, t.catalog, t.product, t.cart, t.contacts, t.profile];
  document.querySelectorAll("nav ul > li").forEach((item, index) => {
    if (index < navMap.length) {
      const badge = item.querySelector(".badge");
      const link = item.querySelector("a");
      if (link) link.firstChild.textContent = navMap[index] + (badge ? " " : "");
    }
  });
  document.querySelectorAll(".site-footer p").forEach((item) => item.textContent = t.footer);
  document.querySelectorAll("h1,h2,h3,a,button,label,legend,p,span,option,dt,dd,title").forEach((item) => {
    if (item.children.length > 0 || item.querySelector("input,select,textarea")) return;
    let original = item.dataset.i18nOriginal;
    if (!original) {
      original = item.textContent.trim();
      if (original) item.dataset.i18nOriginal = original;
    }
    if (!original) return;
    item.textContent = language === "ru" ? original : (pageTranslations[original]?.[language] || original);
  });
  const currencyStatus = document.getElementById("currency-status");
  if (currencyStatus) currencyStatus.textContent = t.currencyFallback;
  const title = document.title;
  if (title.includes(" — Телифонов")) {
    document.title = title.replace(" — Телифонов", language === "ru" ? " — Телифонов" : language === "en" ? " — Telifonov" : " — Telifonow");
  }
  document.dispatchEvent(new Event("language-changed"));
}

function initLanguageSwitcher() {
  const languageSelect = document.getElementById("language-select");
  if (!languageSelect) return;
  languageSelect.value = getLanguage();
  languageSelect.addEventListener("change", () => applyLanguage(languageSelect.value));
  applyLanguage(languageSelect.value);
}

function setFieldError(form, key, message, fields) {
  const output = form.querySelector(`[data-error-for="${key}"]`);
  output.textContent = message;
  fields.forEach((field) => {
    if (message) {
      field.setAttribute("aria-invalid", "true");
    } else {
      field.removeAttribute("aria-invalid");
    }
  });
}

/* ---------- Фильтр и сортировка каталога ---------- */

function parseOptionalNumber(text) {
  return text === "" ? null : Number(text);
}

function getDiagonalClass(diagonal) {
  if (diagonal < 6.3) return "s";
  return diagonal <= 6.7 ? "m" : "l";
}

function readFilters(form) {
  const data = new FormData(form);
  return {
    query: data.get("q").trim().toLowerCase(),
    brand: data.get("brand"),
    min: parseOptionalNumber(data.get("min")),
    max: parseOptionalNumber(data.get("max")),
    memory: data.getAll("mem").map(Number),
    ram: data.getAll("ram").map(Number),
    diagonal: data.get("diag"),
    sort: data.get("sort"),
  };
}

function getPriceError(filters) {
  if ((filters.min !== null && filters.min < 0) || (filters.max !== null && filters.max < 0)) {
    return "Цена не может быть отрицательной.";
  }
  if (filters.min !== null && filters.max !== null && filters.min > filters.max) {
    return "Значение «от» не может быть больше значения «до».";
  }
  return "";
}

function cardMatchesFilters(card, filters) {
  const price = Number(card.dataset.price);
  return (
    card.dataset.name.toLowerCase().includes(filters.query) &&
    (filters.brand === "" || card.dataset.brand === filters.brand) &&
    (filters.min === null || price >= filters.min) &&
    (filters.max === null || price <= filters.max) &&
    (filters.memory.length === 0 || filters.memory.includes(Number(card.dataset.mem))) &&
    (filters.ram.length === 0 || filters.ram.includes(Number(card.dataset.ram))) &&
    (filters.diagonal === "" || getDiagonalClass(Number(card.dataset.diag)) === filters.diagonal)
  );
}

function compareCards(sortMode) {
  return (a, b) => {
    if (sortMode === "name") return a.dataset.name.localeCompare(b.dataset.name, "ru");
    const difference = Number(a.dataset.price) - Number(b.dataset.price);
    return sortMode === "price-desc" ? -difference : difference;
  };
}

function initCatalogFilter() {
  const form = document.getElementById("filter-form");
  if (!form) return;
  const list = document.querySelector(".cards");
  const items = Array.from(list.children);
  const status = document.getElementById("catalog-status");
  const emptyMessage = document.getElementById("empty-message");
  const priceInputs = [form.elements.min, form.elements.max];

  function applyFilters() {
    const filters = readFilters(form);
    const priceError = getPriceError(filters);
    setFieldError(form, "price", priceError, priceInputs);
    if (priceError) return;

    const cardOf = (item) => item.firstElementChild;
    let shown = 0;
    items.forEach((item) => {
      item.hidden = !cardMatchesFilters(cardOf(item), filters);
      if (!item.hidden) shown += 1;
    });
    items
      .slice()
      .sort((a, b) => compareCards(filters.sort)(cardOf(a), cardOf(b)))
      .forEach((item) => list.append(item));
    status.textContent = `Найдено моделей: ${shown}`;
    emptyMessage.hidden = shown !== 0;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    applyFilters();
  });
  form.addEventListener("change", applyFilters);
  form.addEventListener("reset", () => {
    setFieldError(form, "price", "", priceInputs);
    setTimeout(applyFilters, 0);
  });
  applyFilters();
}

/* ---------- Цена в другой валюте (курсы ЦБ РФ) ---------- */

/* ---------- Форма обратной связи ---------- */

function validateFeedback(values) {
  const errors = {};
  if (values.name.length < 2) errors.name = "Введите имя: не меньше двух символов.";
  if (!EMAIL_PATTERN.test(values.email)) errors.email = "Введите почту в формате name@example.ru.";
  if (values.message.length < 10) errors.message = "Сообщение слишком короткое: напишите не меньше 10 символов.";
  if (values.message.length > 500) errors.message = "Сообщение длиннее 500 символов.";
  return errors;
}

function initFeedbackForm() {
  const form = document.getElementById("feedback-form");
  if (!form) return;
  const status = document.getElementById("feedback-status");
  const keys = ["name", "email", "message"];

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    status.textContent = "";
    const values = Object.fromEntries(keys.map((key) => [key, form.elements[key].value.trim()]));
    const errors = validateFeedback(values);
    keys.forEach((key) => setFieldError(form, key, errors[key] || "", [form.elements[key]]));
    const firstInvalid = keys.find((key) => errors[key]);
    if (firstInvalid) {
      form.elements[firstInvalid].focus();
      return;
    }
    status.textContent = translations[getLanguage()].feedbackNotSent;
    form.reset();
  });
  keys.forEach((key) => {
    form.elements[key].addEventListener("input", () => setFieldError(form, key, "", [form.elements[key]]));
  });
}

initFeedbackForm();
async function loadCurrencyRates() {
  try {
    const response = await fetch(CBR_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const { USD, EUR, PLN } = data.Valute;
    currencyRates = {
      RUB: 1,
      USD: USD.Value / USD.Nominal,
      EUR: EUR.Value / EUR.Nominal,
      PLN: PLN ? PLN.Value / PLN.Nominal : 22,
    };
    document.dispatchEvent(new Event("language-changed"));
  } catch (error) {
    currencyRates = { RUB: 1, USD: 90, EUR: 100, PLN: 22 };
    const main = document.querySelector("main");
    if (main) {
      const status = document.createElement("p");
      status.id = "currency-status";
      status.className = "status";
      status.setAttribute("role", "status");
      status.textContent = translations[getLanguage()].currencyFallback;
      main.prepend(status);
    }
  }
}

initLanguageSwitcher();
loadCurrencyRates();
