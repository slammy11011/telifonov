"use strict";

const TOKEN_KEY = "token";
const CART_KEY = "cart";
const MAX_QUANTITY = 20;

/* ---------- Общие функции ---------- */

function escapeHtml(text) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(text).replace(/[&<>"']/g, (char) => map[char]);
}

function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch (error) {
    return null;
  }
}

function saveToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch (error) {
    /* без хранилища вход действует до перезагрузки */
  }
}

function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch (error) {
    /* ничего не делаем */
  }
}

async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(path, { ...options, headers });
  } catch (error) {
    throw new Error("Нет связи с сервером. Проверьте подключение и повторите.");
  }
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    /* ответ без тела */
  }
  if (!response.ok) {
    const message = data && typeof data.detail === "string" ? data.detail : `Ошибка сервера (${response.status}).`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

function formatDate(serverDate) {
  const config = LANGUAGE_CONFIG[getLanguage()];
  return new Date(serverDate.replace(" ", "T") + "Z").toLocaleString(config.locale);
}

function formatDiagonal(diagonal) {
  return `${String(diagonal).replace(".", ",")}″`;
}

/* ---------- Вход, регистрация, выход ---------- */

function updateAuthNav() {
  const item = document.getElementById("auth-item");
  if (!item) return;
  if (getToken()) {
    item.innerHTML = `<button class="login" type="button" id="logout-button">${translations[getLanguage()].logout}</button>`;
    item.querySelector("button").addEventListener("click", logout);
  } else {
    item.innerHTML = `<a class="login" href="#login">${translations[getLanguage()].login}</a>`;
  }
}

async function logout() {
  try {
    await apiRequest("/api/logout", { method: "POST" });
  } catch (error) {
    /* токен всё равно удаляем на стороне браузера */
  }
  clearToken();
  updateAuthNav();
  document.dispatchEvent(new Event("auth-changed"));
}

function validateAuthValues(values, isRegister) {
  const errors = {};
  if (isRegister && values.name.length < 2) errors.name = "Введите имя: не меньше двух символов.";
  if (!EMAIL_PATTERN.test(values.email)) errors.email = "Введите почту в формате name@example.ru.";
  if (isRegister && values.password.length < 8) errors.password = "Пароль: не меньше 8 символов.";
  if (!isRegister && values.password === "") errors.password = "Введите пароль.";
  return errors;
}

function initAuthForm(mode) {
  const form = document.getElementById(`${mode}-form`);
  if (!form) return;
  const isRegister = mode === "register";
  const keys = isRegister ? ["name", "email", "password"] : ["email", "password"];

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setFieldError(form, "form", "", []);
    const values = Object.fromEntries(
      keys.map((key) => [key, key === "password" ? form.elements[key].value : form.elements[key].value.trim()])
    );
    const errors = validateAuthValues(values, isRegister);
    keys.forEach((key) => setFieldError(form, key, errors[key] || "", [form.elements[key]]));
    if (Object.keys(errors).length > 0) return;
    try {
      const data = await apiRequest(`/api/${mode}`, { method: "POST", body: JSON.stringify(values) });
      saveToken(data.token);
      form.reset();
      location.hash = "";
      updateAuthNav();
      document.dispatchEvent(new Event("auth-changed"));
    } catch (error) {
      setFieldError(form, "form", error.message, []);
    }
  });
}

/* ---------- Каталог ---------- */

function renderProductCard(product) {
  const name = escapeHtml(product.name);
  return `<li><article class="card" data-id="${product.id}" data-name="${name}" data-brand="${escapeHtml(product.brand)}" data-price="${product.price}" data-mem="${product.memory}" data-ram="${product.ram}" data-diag="${product.diagonal}">
<img src="images/${escapeHtml(product.image)}" alt="${name}" width="300" height="300" loading="lazy">
<h3>${name}</h3>
<p>Экран ${formatDiagonal(product.diagonal)}, ${product.ram} ГБ ОЗУ, аккумулятор ${product.battery} мА·ч</p>
<p class="price">${formatRub(product.price)}</p>
<div class="actions"><a class="btn ghost" href="product.html?id=${product.id}">Подробнее</a><button class="btn" type="button" data-add>В корзину</button></div>
</article></li>`;
}

async function initProductList() {
  const list = document.querySelector(".cards");
  if (!list) return;
  const status = document.getElementById("catalog-status");
  status.textContent = "Загрузка каталога…";
  const query = list.dataset.limit ? `?limit=${list.dataset.limit}` : "";
  try {
    const products = await apiRequest(`/api/products${query}`);
    list.innerHTML = products.map(renderProductCard).join("");
    initCatalogFilter();
  } catch (error) {
    status.textContent = `Не удалось загрузить каталог. ${error.message}`;
  }
}

/* ---------- Страница товара ---------- */

async function initProductPage() {
  const article = document.getElementById("product");
  if (!article) return;
  const status = document.getElementById("product-status");
  const title = document.getElementById("product-title");
  const id = Number(new URLSearchParams(location.search).get("id")) || 1;
  try {
    const product = await apiRequest(`/api/products/${id}`);
    const specs = [
      ["Производитель", product.brand],
      ["Диагональ экрана", formatDiagonal(product.diagonal)],
      ["Оперативная память", `${product.ram} ГБ`],
      ["Встроенная память", `${product.memory} ГБ`],
      ["Аккумулятор", `${product.battery} мА·ч`],
      ["Гарантия", "12 месяцев"],
    ];
    document.title = `${product.name} — Телифонов`;
    article.dataset.id = product.id;
    const image = document.getElementById("product-image");
    image.src = `images/${product.image}`;
    image.alt = product.name;
    title.textContent = product.name;
    document.getElementById("product-description").textContent = product.description;
    document.getElementById("product-specs").innerHTML = specs
      .map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`)
      .join("");
    const price = document.getElementById("price-output");
    price.dataset.priceRub = product.price;
    price.textContent = formatRub(product.price);
  } catch (error) {
    title.textContent = "Товар не найден";
    status.textContent = error.message;
  }
}

/* ---------- Корзина ---------- */

function readCart() {
  try {
    const cart = JSON.parse(localStorage.getItem(CART_KEY));
    return cart && typeof cart === "object" ? cart : {};
  } catch (error) {
    return {};
  }
}

function writeCart(cart) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch (error) {
    /* корзина живёт до перезагрузки страницы */
  }
}

function countCartItems(cart) {
  return Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
}

function initCartCounter() {
  const badge = document.getElementById("cart-count");
  if (!badge) return;

  function renderBadge() {
    const count = countCartItems(readCart());
    badge.textContent = count;
    badge.hidden = count === 0;
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-add]");
    if (!button) return;
    const id = button.closest("[data-id]").dataset.id;
    const cart = readCart();
    cart[id] = Math.min((cart[id] || 0) + 1, MAX_QUANTITY);
    writeCart(cart);
    renderBadge();
    button.textContent = "Добавлено";
    setTimeout(() => (button.textContent = "В корзину"), 1500);
  });
  document.addEventListener("cart-changed", renderBadge);
  renderBadge();
}

function renderCartRow(product, quantity) {
  const name = escapeHtml(product.name);
  return `<li class="cart-item" data-id="${product.id}" data-price="${product.price}"><img src="images/${escapeHtml(product.image)}" alt="${name}" width="80" height="80"><div><h2>${name}</h2><p>${formatRub(product.price)} за штуку</p>
<label>Количество<input type="number" value="${quantity}" min="1" max="${MAX_QUANTITY}"></label></div><p class="price item-sum"></p><button class="btn ghost" type="button" data-remove>Убрать</button></li>`;
}

async function initCartPage() {
  const list = document.querySelector(".cart");
  if (!list) return;
  const status = document.getElementById("cart-status");
  const orderStatus = document.getElementById("order-status");
  const orderButton = document.getElementById("order-button");
  const emptyItem = document.getElementById("cart-empty");

  function recalculateCart() {
    const cart = {};
    let total = 0;
    const rows = list.querySelectorAll(".cart-item");
    rows.forEach((row) => {
      const input = row.querySelector("input[type=number]");
      const quantity = Math.min(MAX_QUANTITY, Math.max(1, parseInt(input.value, 10) || 1));
      cart[row.dataset.id] = quantity;
      const sum = Number(row.dataset.price) * quantity;
      row.querySelector(".item-sum").textContent = formatRub(sum);
      total += sum;
    });
    writeCart(cart);
    document.dispatchEvent(new Event("cart-changed"));
    document.getElementById("cart-total").textContent = formatRub(total);
    document.getElementById("cart-items").textContent = countCartItems(cart);
    emptyItem.hidden = rows.length !== 0;
    orderButton.disabled = rows.length === 0;
  }

  async function loadCart() {
    status.textContent = "Загрузка корзины…";
    const cart = readCart();
    try {
      const products = await apiRequest("/api/products");
      list.querySelectorAll(".cart-item").forEach((row) => row.remove());
      products
        .filter((product) => cart[product.id])
        .forEach((product) => list.insertAdjacentHTML("beforeend", renderCartRow(product, cart[product.id])));
      status.textContent = "";
      recalculateCart();
    } catch (error) {
      status.textContent = error.message;
      orderButton.disabled = true;
    }
  }

  async function placeOrder() {
    if (orderButton.disabled) return;
    if (!getToken()) {
      orderStatus.textContent = "Войдите в аккаунт, чтобы оформить заказ.";
      location.hash = "#login";
      return;
    }
    const items = Array.from(list.querySelectorAll(".cart-item")).map((row) => ({
      product_id: Number(row.dataset.id),
      quantity: Number(row.querySelector("input[type=number]").value),
    }));
    orderButton.disabled = true;
    try {
      const order = await apiRequest("/api/orders", { method: "POST", body: JSON.stringify({ items }) });
      writeCart({});
      document.dispatchEvent(new Event("cart-changed"));
      await loadCart();
      orderStatus.innerHTML = `Заказ №${order.id} оформлен на сумму ${formatRub(order.total)}. Он есть в <a href="profile.html">профиле</a>.`;
    } catch (error) {
      orderStatus.textContent = error.message;
      orderButton.disabled = false;
    }
  }

  if (!list.dataset.handlersBound) {
    list.dataset.handlersBound = "true";
    list.addEventListener("input", (event) => {
      if (event.target.matches("input[type=number]")) recalculateCart();
    });
    list.addEventListener("click", (event) => {
      const button = event.target.closest("[data-remove]");
      if (!button) return;
      button.closest(".cart-item").remove();
      recalculateCart();
    });
    orderButton.addEventListener("click", placeOrder);
  }
  loadCart();
}

/* ---------- Профиль и заказы ---------- */

function renderOrder(order) {
  const lines = order.items
    .map((item) => `<li>${escapeHtml(item.name)}: ${item.quantity} × ${formatRub(item.price)}</li>`)
    .join("");
  return `<li class="order"><h3>Заказ №${order.id} от ${formatDate(order.created_at)}</h3><ul>${lines}</ul><p class="price">${formatRub(order.total)}</p></li>`;
}

async function initProfilePage() {
  const status = document.getElementById("profile-status");
  if (!status) return;
  const info = document.getElementById("profile-info");
  const ordersBox = document.getElementById("profile-orders");
  const loginPrompt = 'Войдите в аккаунт, чтобы увидеть профиль и заказы: <a href="#login">Войти</a>';
  info.hidden = true;
  ordersBox.hidden = true;
  if (!getToken()) {
    status.innerHTML = loginPrompt;
    return;
  }
  status.textContent = "Загрузка…";
  try {
    const [user, orders] = await Promise.all([apiRequest("/api/me"), apiRequest("/api/orders")]);
    document.getElementById("profile-name").textContent = user.name;
    document.getElementById("profile-email").textContent = user.email;
    document.getElementById("orders-list").innerHTML = orders.map(renderOrder).join("");
    document.getElementById("orders-empty").hidden = orders.length !== 0;
    status.textContent = "";
    info.hidden = false;
    ordersBox.hidden = false;
  } catch (error) {
    if (error.status === 401) {
      clearToken();
      updateAuthNav();
      status.innerHTML = loginPrompt;
    } else {
      status.textContent = error.message;
    }
  }
}

updateAuthNav();
initAuthForm("login");
initAuthForm("register");
initCartCounter();
initProductList();
initProductPage();
initCartPage();
initProfilePage();
document.addEventListener("auth-changed", initProfilePage);
document.addEventListener("language-changed", () => {
  updateAuthNav();
  const priceOutput = document.getElementById("price-output");
  if (priceOutput && priceOutput.dataset.priceRub) {
    priceOutput.textContent = formatRub(Number(priceOutput.dataset.priceRub));
  }
  if (document.querySelector(".cart")) initCartPage();
  if (document.querySelector(".cards")) initProductList();
  if (document.getElementById("profile-status")) initProfilePage();
});
