"use strict";

const CBR_URL = "https://www.cbr-xml-daily.ru/daily_json.js";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* ---------- Общие функции ---------- */

function formatRub(value) {
  return new Intl.NumberFormat("ru-RU").format(Math.round(value)) + "\u00a0₽";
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

function initCurrencySwitcher() {
  const select = document.getElementById("currency-select");
  if (!select) return;
  const output = document.getElementById("price-output");
  const status = document.getElementById("rates-status");
  const retryButton = document.getElementById("rates-retry");
  const priceRub = Number(output.dataset.priceRub);
  let rates = { RUB: 1 };

  function showPrice() {
    const currency = select.value;
    if (currency === "RUB") {
      output.textContent = formatRub(priceRub);
      return;
    }
    const converted = priceRub / rates[currency];
    output.textContent = new Intl.NumberFormat("ru-RU", { style: "currency", currency }).format(converted);
  }

  function describeRates(data) {
    const date = new Date(data.Date).toLocaleDateString("ru-RU");
    const usd = rates.USD.toFixed(2).replace(".", ",");
    const eur = rates.EUR.toFixed(2).replace(".", ",");
    return `Курс ЦБ РФ на ${date}: 1 $ = ${usd} ₽, 1 € = ${eur} ₽.`;
  }

  async function loadRates() {
    status.textContent = "Загрузка курсов ЦБ РФ…";
    retryButton.hidden = true;
    select.disabled = true;
    try {
      const response = await fetch(CBR_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const { USD, EUR } = data.Valute;
      rates = { RUB: 1, USD: USD.Value / USD.Nominal, EUR: EUR.Value / EUR.Nominal };
      status.textContent = describeRates(data);
      select.disabled = false;
    } catch (error) {
      status.textContent = "Не удалось загрузить курсы валют. Цена показана в рублях.";
      retryButton.hidden = false;
      select.value = "RUB";
      showPrice();
    }
  }

  select.addEventListener("change", showPrice);
  retryButton.addEventListener("click", loadRates);
  loadRates();
}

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
    status.textContent = `Спасибо, ${values.name}! Данные в порядке. Сохранять сообщения форма начнёт после подключения сервера.`;
    form.reset();
  });
  keys.forEach((key) => {
    form.elements[key].addEventListener("input", () => setFieldError(form, key, "", [form.elements[key]]));
  });
}

initFeedbackForm();
