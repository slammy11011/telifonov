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
    brand: "Телифон",
    register: "Регистрация", footer: "© 2026 Телифон. Учебный проект, цены ориентировочные.",
    loadingCatalog: "Загрузка каталога…", foundModels: "Найдено моделей",
    feedbackNotSent: "Форма демонстрационная: сообщение не отправлено и не сохранено.",
    currencyFallback: "Не удалось получить актуальные курсы валют. Отображаются ориентировочные значения.",
    loading: "Загрузка…",
    networkError: "Нет связи с сервером. Проверьте подключение и повторите.",
    catalogError: "Не удалось загрузить каталог. {error}",
    productDescription: "Экран {diagonal}, {ram} ГБ ОЗУ, аккумулятор {battery} мА·ч",
    perItem: "{price} за штуку",
    orderPrompt: "Войдите в аккаунт, чтобы оформить заказ.",
    orderPlaced: "Заказ №{id} оформлен на сумму {total}.",
    orderProfileLink: "Открыть профиль",
    orderHeading: "Заказ №{id} от {date}",
    profilePrompt: "Войдите в аккаунт, чтобы увидеть профиль и заказы.",
    ramValue: "{value} ГБ",
    batteryValue: "{value} мА·ч",
    warrantyValue: "12 месяцев",
  },
  en: {
    home: "Home", catalog: "Catalog", product: "Product", cart: "Cart",
    contacts: "Contacts", profile: "Profile", login: "Sign in", logout: "Sign out",
    brand: "Telifon",
    register: "Registration", footer: "© 2026 Telifon. Educational project, indicative prices.",
    loadingCatalog: "Loading catalog…", foundModels: "Models found",
    feedbackNotSent: "This is a demo form: your message was not sent or saved.",
    currencyFallback: "Could not load current exchange rates. Indicative rates are shown.",
    loading: "Loading…",
    networkError: "Could not connect to the server. Check your connection and try again.",
    catalogError: "Could not load the catalog. {error}",
    productDescription: "{diagonal} screen, {ram} GB RAM, {battery} mAh battery",
    perItem: "{price} per item",
    orderPrompt: "Sign in to place an order.",
    orderPlaced: "Order #{id} placed for {total}.",
    orderProfileLink: "View profile",
    orderHeading: "Order #{id} from {date}",
    profilePrompt: "Sign in to view your profile and orders.",
    ramValue: "{value} GB",
    batteryValue: "{value} mAh",
    warrantyValue: "12 months",
  },
  pl: {
    home: "Strona główna", catalog: "Katalog", product: "Produkt", cart: "Koszyk",
    contacts: "Kontakt", profile: "Profil", login: "Zaloguj się", logout: "Wyloguj się",
    brand: "Telifon",
    register: "Rejestracja", footer: "© 2026 Telifon. Projekt edukacyjny, ceny orientacyjne.",
    loadingCatalog: "Ładowanie katalogu…", foundModels: "Znaleziono modeli",
    feedbackNotSent: "To formularz demonstracyjny: wiadomość nie została wysłana ani zapisana.",
    currencyFallback: "Nie udało się pobrać aktualnych kursów walut. Wyświetlane są orientacyjne wartości.",
    loading: "Ładowanie…",
    networkError: "Brak połączenia z serwerem. Sprawdź połączenie i spróbuj ponownie.",
    catalogError: "Nie udało się wczytać katalogu. {error}",
    productDescription: "Ekran {diagonal}, {ram} GB RAM, bateria {battery} mAh",
    perItem: "{price} za sztukę",
    orderPrompt: "Zaloguj się, aby złożyć zamówienie.",
    orderPlaced: "Zamówienie nr {id} złożone na kwotę {total}.",
    orderProfileLink: "Otwórz profil",
    orderHeading: "Zamówienie nr {id} z dnia {date}",
    profilePrompt: "Zaloguj się, aby zobaczyć profil i zamówienia.",
    ramValue: "{value} GB",
    batteryValue: "{value} mAh",
    warrantyValue: "12 miesięcy",
  },
};

const pageTranslations = {
  "Телифон": { en: "Telifon", pl: "Telifon" },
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
  "Подобрать смартфон": { en: "Find a smartphone", pl: "Dobierz smartfon" },
  "Смотреть каталог": { en: "Browse the catalog", pl: "Zobacz katalog" },
  "Смартфоны для ваших задач": { en: "Smartphones for your needs", pl: "Smartfony dopasowane do Twoich potrzeb" },
  "По цене": { en: "By price", pl: "Według ceny" },
  "По памяти": { en: "By storage", pl: "Według pamięci" },
  "По диагонали": { en: "By screen size", pl: "Według przekątnej" },
  "Критерии подбора": { en: "Selection criteria", pl: "Kryteria wyboru" },
  "Популярные модели": { en: "Popular models", pl: "Popularne modele" },
  "Все модели в каталоге": { en: "All models in catalog", pl: "Wszystkie modele w katalogu" },
  "Подбор": { en: "Filters", pl: "Filtrowanie" },
  "Поиск по названию": { en: "Search by name", pl: "Szukaj po nazwie" },
  "Производитель": { en: "Manufacturer", pl: "Producent" },
  "Все": { en: "All", pl: "Wszystkie" },
  "Цена, ₽": { en: "Price, RUB", pl: "Cena, RUB" },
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
  "Характеристики": { en: "Specifications", pl: "Specyfikacja" },
  "Назад в каталог": { en: "Back to catalog", pl: "Powrót do katalogu" },
  "Итого": { en: "Total", pl: "Razem" },
  "Товаров": { en: "Items", pl: "Towary" },
  "Оформить заказ": { en: "Place order", pl: "Złóż zamówienie" },
  "Мои данные": { en: "My details", pl: "Moje dane" },
  "Имя": { en: "Name", pl: "Imię" },
  "Почта": { en: "Email", pl: "E-mail" },
  "Мои заказы": { en: "My orders", pl: "Moje zamówienia" },
  "Как нас найти": { en: "How to find us", pl: "Jak nas znaleźć" },
  "Напишите нам": { en: "Write to us", pl: "Napisz do nas" },
  "Адрес": { en: "Address", pl: "Adres" },
  "Телефон": { en: "Phone", pl: "Telefon" },
  "Режим работы": { en: "Opening hours", pl: "Godziny pracy" },
  "Сообщение": { en: "Message", pl: "Wiadomość" },
  "Отправить": { en: "Send", pl: "Wyślij" },
  "Телифон: смартфоны без сложного выбора": { en: "Telifon: smartphones, simply chosen", pl: "Telifon: smartfon bez trudnego wyboru" },
  "Загрузка товара…": { en: "Loading product…", pl: "Ładowanie produktu…" },
  "Товар не найден": { en: "Product not found", pl: "Nie znaleziono produktu" },
  "Сравните характеристики и подберите смартфон по цене, памяти и размеру экрана.": {
    en: "Compare specifications and find a phone by price, storage, and screen size.",
    pl: "Porównaj specyfikacje i dobierz smartfon według ceny, pamięci i przekątnej ekranu.",
  },
  "Вход в аккаунт": { en: "Sign in to your account", pl: "Logowanie do konta" },
  "Зарегистрироваться": { en: "Register", pl: "Zarejestruj się" },
  "Электронная почта": { en: "Email address", pl: "Adres e-mail" },
  "Пароль": { en: "Password", pl: "Hasło" },
  "Пароль (не меньше 8 символов)": { en: "Password (at least 8 characters)", pl: "Hasło (co najmniej 8 znaków)" },
  "Нет аккаунта? Зарегистрироваться": { en: "No account? Register", pl: "Nie masz konta? Zarejestruj się" },
  "Уже есть аккаунт? Войти": { en: "Already have an account? Sign in", pl: "Masz już konto? Zaloguj się" },
  "Закрыть": { en: "Close", pl: "Zamknij" },
  "Все модели": { en: "All models", pl: "Wszystkie modele" },
  "Фильтры": { en: "Filters", pl: "Filtry" },
  "Например, Galaxy": { en: "For example, Galaxy", pl: "Na przykład Galaxy" },
  "Цена от": { en: "Minimum price", pl: "Cena od" },
  "Цена до": { en: "Maximum price", pl: "Cena do" },
  "от": { en: "from", pl: "od" },
  "до": { en: "to", pl: "do" },
  "до 6,3″": { en: "up to 6.3″", pl: "do 6,3″" },
  "6,3–6,7″": { en: "6.3–6.7″", pl: "6,3–6,7″" },
  "более 6,7″": { en: "over 6.7″", pl: "powyżej 6,7″" },
  "Добавлено": { en: "Added", pl: "Dodano" },
  "По таким условиям ничего не найдено. Измените фильтры или сбросьте их.": {
    en: "No models match these filters. Change or reset the filters.",
    pl: "Brak modeli spełniających te warunki. Zmień lub wyczyść filtry.",
  },
  "Корзина пуста.": { en: "Your cart is empty.", pl: "Koszyk jest pusty." },
  "Выбрать телефон в каталоге": { en: "Browse phones in the catalog", pl: "Wybierz telefon z katalogu" },
  "Товаров:": { en: "Items:", pl: "Produkty:" },
  "Количество": { en: "Quantity", pl: "Liczba sztuk" },
  "Убрать": { en: "Remove", pl: "Usuń" },
  "Заказов пока нет.": { en: "You have no orders yet.", pl: "Nie masz jeszcze żadnych zamówień." },
  "Выбрать телефон": { en: "Browse phones", pl: "Wybierz telefon" },
  "Подбираем смартфон по вашим задачам.": {
    en: "Find a smartphone that fits your needs.",
    pl: "Dobierz smartfon do swoich potrzeb.",
  },
  "Ежедневно, 10:00–21:00": { en: "Daily, 10:00–21:00", pl: "Codziennie, 10:00–21:00" },
  "г. Санкт-Петербург, ул. Примерная, д. 10": { en: "10 Primernaya St., Saint Petersburg", pl: "ul. Przykładowa 10, Sankt Petersburg" },
  "Язык": { en: "Language", pl: "Język" },
  "Основное меню": { en: "Main menu", pl: "Menu główne" },
  "Смартфон Apple iPhone 15": { en: "Apple iPhone 15 smartphone", pl: "Smartfon Apple iPhone 15" },
  "Фото смартфона": { en: "Smartphone photo", pl: "Zdjęcie smartfona" },
  "6 ГБ": { en: "6 GB", pl: "6 GB" },
  "8 ГБ": { en: "8 GB", pl: "8 GB" },
  "12 ГБ": { en: "12 GB", pl: "12 GB" },
  "128 ГБ": { en: "128 GB", pl: "128 GB" },
  "256 ГБ": { en: "256 GB", pl: "256 GB" },
  "Цена не может быть отрицательной.": { en: "Price cannot be negative.", pl: "Cena nie może być ujemna." },
  "Значение «от» не может быть больше значения «до».": {
    en: "The minimum price cannot be greater than the maximum price.",
    pl: "Cena minimalna nie może być wyższa od maksymalnej.",
  },
  "Введите имя: не меньше двух символов.": { en: "Enter a name with at least two characters.", pl: "Wpisz imię składające się z co najmniej dwóch znaków." },
  "Введите почту в формате name@example.ru.": { en: "Enter a valid email address.", pl: "Wpisz prawidłowy adres e-mail." },
  "Пароль: не меньше 8 символов.": { en: "Password must be at least 8 characters long.", pl: "Hasło musi mieć co najmniej 8 znaków." },
  "Введите пароль.": { en: "Enter your password.", pl: "Wpisz hasło." },
  "Сообщение слишком короткое: напишите не меньше 10 символов.": {
    en: "Message is too short. Write at least 10 characters.",
    pl: "Wiadomość jest za krótka. Wpisz co najmniej 10 znaków.",
  },
  "Сообщение длиннее 500 символов.": { en: "Message cannot exceed 500 characters.", pl: "Wiadomość nie może przekraczać 500 znaków." },
  "Требуется вход в аккаунт.": { en: "Sign in to your account.", pl: "Zaloguj się na swoje konto." },
  "Сессия недействительна. Войдите снова.": { en: "Your session has expired. Sign in again.", pl: "Sesja wygasła. Zaloguj się ponownie." },
  "Товар не найден.": { en: "Product not found.", pl: "Nie znaleziono produktu." },
  "Пароль слишком длинный: не больше 72 байт.": { en: "Password is too long: it must not exceed 72 bytes.", pl: "Hasło jest za długie: nie może przekraczać 72 bajtów." },
  "Пользователь с такой почтой уже зарегистрирован.": { en: "An account with this email is already registered.", pl: "Konto z tym adresem e-mail jest już zarejestrowane." },
  "Неверная почта или пароль.": { en: "Incorrect email or password.", pl: "Nieprawidłowy e-mail lub hasło." },
  "Некорректный запрос.": { en: "Invalid request.", pl: "Nieprawidłowe żądanie." },
  "Аккумулятор": { en: "Battery", pl: "Bateria" },
  "Встроенная память": { en: "Storage", pl: "Pamięć wbudowana" },
  "Гарантия": { en: "Warranty", pl: "Gwarancja" },
  "Экран": { en: "Screen", pl: "Ekran" },
  "ОЗУ": { en: "RAM", pl: "RAM" },
  "Компактный смартфон с аккуратной камерой и долгой поддержкой обновлений.": {
    en: "A compact smartphone with a capable camera and long-term software support.",
    pl: "Kompaktowy smartfon z dobrym aparatem i długim okresem aktualizacji.",
  },
  "Компактный флагман с ярким экраном и мощным процессором. Подходит для фото, игр и повседневных задач.": {
    en: "A compact flagship with a bright display and powerful processor for photos, gaming, and everyday tasks.",
    pl: "Kompaktowy flagowiec z jasnym ekranem i wydajnym procesorem do zdjęć, gier i codziennych zadań.",
  },
  "Большой экран, быстрая зарядка и камера с оптикой для съёмки в темноте.": {
    en: "A large display, fast charging, and a camera with optics for low-light photography.",
    pl: "Duży ekran, szybkie ładowanie i aparat z optyką do zdjęć w słabym świetle.",
  },
  "Чистый Android и сильная обработка снимков по доступной цене.": {
    en: "A clean Android experience and powerful photo processing at an affordable price.",
    pl: "Czysty Android i zaawansowane przetwarzanie zdjęć w przystępnej cenie.",
  },
  "Тонкий корпус, портретная камера и ёмкий аккумулятор.": {
    en: "A slim design, portrait camera, and high-capacity battery.",
    pl: "Smukła obudowa, aparat portretowy i pojemna bateria.",
  },
  "Производительный середняк для игр: быстрый процессор и плавный экран.": {
    en: "A capable mid-range gaming phone with a fast processor and smooth display.",
    pl: "Wydajny smartfon ze średniej półki do gier, z szybkim procesorem i płynnym ekranem.",
  },
  "Телеобъектив в средней цене и аккуратный дизайн.": {
    en: "A telephoto lens at a mid-range price, paired with a refined design.",
    pl: "Teleobiektyw w średniej cenie i dopracowany wygląd.",
  },
  "Надёжный середняк с защитой от воды и экраном AMOLED.": {
    en: "A reliable mid-range phone with water resistance and an AMOLED display.",
    pl: "Niezawodny smartfon ze średniej półki, z odpornością na wodę i ekranem AMOLED.",
  },
  "Бюджетный смартфон с большим экраном и беспроводной зарядкой.": {
    en: "A budget smartphone with a large display and wireless charging.",
    pl: "Budżetowy smartfon z dużym ekranem i ładowaniem bezprzewodowym.",
  },
  "Недорогой телефон с большим объёмом памяти для повседневных задач.": {
    en: "An affordable phone with plenty of storage for everyday tasks.",
    pl: "Niedrogi telefon z dużą ilością pamięci do codziennych zadań.",
  },
  "Необычный дизайн с подсветкой на задней панели и чистая оболочка.": {
    en: "An unconventional design with a lit rear panel and a clean interface.",
    pl: "Oryginalny wygląd z podświetlanym tylnym panelem i czystym interfejsem.",
  },
  "Лёгкий смартфон с изогнутым экраном и быстрой зарядкой.": {
    en: "A lightweight smartphone with a curved display and fast charging.",
    pl: "Lekki smartfon z zakrzywionym ekranem i szybkim ładowaniem.",
  },
  "Очень быстрая зарядка и экран с высокой частотой обновления.": {
    en: "Very fast charging and a high-refresh-rate display.",
    pl: "Bardzo szybkie ładowanie i ekran o wysokiej częstotliwości odświeżania.",
  },
  "Смартфон для портретной съёмки с мягкой подсветкой камеры.": {
    en: "A smartphone for portrait photography with soft camera lighting.",
    pl: "Smartfon do zdjęć portretowych z delikatnym podświetleniem aparatu.",
  },
  "Тонкий корпус и стабильная съёмка видео при плохом свете.": {
    en: "A slim design and stable video recording in low light.",
    pl: "Smukła obudowa i stabilne nagrywanie wideo przy słabym oświetleniu.",
  },
  "Доступная версия флагмана: хороший экран и камера.": {
    en: "An affordable flagship edition with a quality display and camera.",
    pl: "Przystępna cenowo wersja flagowca z dobrym ekranem i aparatem.",
  },
};

/* ---------- Общие функции ---------- */

function getLanguage() {
  const saved = localStorage.getItem(LANGUAGE_KEY);
  return LANGUAGE_CONFIG[saved] ? saved : "ru";
}

function translateText(text) {
  const language = getLanguage();
  if (language === "ru") return text;
  const mapped = pageTranslations[text]?.[language];
  if (mapped) return mapped;
  const invalidField = text.match(/^Некорректное значение поля «([^»]+)»\.$/);
  if (invalidField) {
    const field = invalidField[1];
    return language === "en" ? `Invalid value for field "${field}".` : `Nieprawidłowa wartość pola „${field}”.`;
  }
  const missingProduct = text.match(/^Товар №(\d+) не найден\.$/);
  if (missingProduct) {
    return language === "en"
      ? `Product #${missingProduct[1]} not found.`
      : `Nie znaleziono produktu nr ${missingProduct[1]}.`;
  }
  const serverError = text.match(/^Ошибка сервера \((\d+)\)\.$/);
  if (serverError) {
    return language === "en" ? `Server error (${serverError[1]}).` : `Błąd serwera (${serverError[1]}).`;
  }
  return text;
}

function formatMessage(key, values = {}) {
  let message = translations[getLanguage()][key];
  Object.entries(values).forEach(([name, value]) => {
    message = message.split(`{${name}}`).join(String(value));
  });
  return message;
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
  const originalTextNodes = applyLanguage.originalTextNodes || (applyLanguage.originalTextNodes = new WeakMap());
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const original = originalTextNodes.has(node) ? originalTextNodes.get(node) : node.textContent;
    if (!original.trim()) continue;
    originalTextNodes.set(node, original);
    const leading = original.match(/^\s*/)[0];
    const trailing = original.match(/\s*$/)[0];
    node.textContent = leading + translateText(original.trim()) + trailing;
  }
  document.querySelectorAll(".error[data-i18n-original]").forEach((item) => {
    item.textContent = translateText(item.dataset.i18nOriginal);
  });
  const originalAttributes = applyLanguage.originalAttributes || (applyLanguage.originalAttributes = new WeakMap());
  document.querySelectorAll("[placeholder],[aria-label],[alt]").forEach((element) => {
    if (element.id === "product-image") return;
    let values = originalAttributes.get(element);
    if (!values) {
      values = {};
      ["placeholder", "aria-label", "alt"].forEach((attribute) => {
        if (element.hasAttribute(attribute)) values[attribute] = element.getAttribute(attribute);
      });
      originalAttributes.set(element, values);
    }
    Object.entries(values).forEach(([attribute, original]) => {
      element.setAttribute(attribute, translateText(original));
    });
  });
  document.querySelectorAll(".site-footer p").forEach((item) => item.textContent = t.footer);
  const currencyStatus = document.getElementById("currency-status");
  if (currencyStatus) currencyStatus.textContent = t.currencyFallback;
  const feedbackStatus = document.getElementById("feedback-status");
  if (feedbackStatus && feedbackStatus.dataset.demoNotice === "true") feedbackStatus.textContent = t.feedbackNotSent;
  const titleElement = document.querySelector("title");
  if (titleElement) {
    const original = titleElement.dataset.i18nOriginal || titleElement.textContent;
    titleElement.dataset.i18nOriginal = original;
    document.title = `${translateText(original.split(" — ")[0])} — ${t.brand}`;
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
  output.dataset.i18nOriginal = message;
  output.textContent = translateText(message);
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
    if (sortMode === "name") return a.dataset.name.localeCompare(b.dataset.name, getLanguage());
    const difference = Number(a.dataset.price) - Number(b.dataset.price);
    return sortMode === "price-desc" ? -difference : difference;
  };
}

function initCatalogFilter() {
  const form = document.getElementById("filter-form");
  if (!form) return;
  const list = document.querySelector(".cards");
  const status = document.getElementById("catalog-status");
  const emptyMessage = document.getElementById("empty-message");
  const priceInputs = [form.elements.min, form.elements.max];

  function applyFilters() {
    const filters = readFilters(form);
    const priceError = getPriceError(filters);
    setFieldError(form, "price", priceError, priceInputs);
    if (priceError) return;

    const items = Array.from(list.children);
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
    status.textContent = `${translations[getLanguage()].foundModels}: ${shown}`;
    emptyMessage.hidden = shown !== 0;
  }

  if (!form.dataset.handlersBound) {
    form.dataset.handlersBound = "true";
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      applyFilters();
    });
    form.addEventListener("change", applyFilters);
    form.addEventListener("reset", () => {
      setFieldError(form, "price", "", priceInputs);
      setTimeout(applyFilters, 0);
    });
  }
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
    status.dataset.demoNotice = "true";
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
    let status = document.getElementById("currency-status");
    const main = document.querySelector("main");
    if (!status && main) {
      status = document.createElement("p");
      status.id = "currency-status";
      status.className = "status";
      status.setAttribute("role", "status");
      main.prepend(status);
    }
    if (status) status.textContent = translations[getLanguage()].currencyFallback;
    document.dispatchEvent(new Event("language-changed"));
  }
}

initLanguageSwitcher();
loadCurrencyRates();
