"use strict";

const TOKEN_KEY = "token";
const CART_KEY = "cart";
const MAX_QUANTITY = 20;
const PROFILE_ORDER_PAGE_SIZE = 5;
let catalogProducts = [];
let profileOrders = [];
let visibleOrderCount = PROFILE_ORDER_PAGE_SIZE;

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

function clearCart() {
  try {
    localStorage.removeItem(CART_KEY);
  } catch (error) {
    showAuthStatus(translateText("Не удалось очистить корзину."));
    return false;
  }
  document.dispatchEvent(new Event("cart-changed"));
  return true;
}

async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(path, { ...options, headers });
  } catch (error) {
    throw new Error(translations[getLanguage()].networkError);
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
  const separator = getLanguage() === "en" ? "." : ",";
  return `${String(diagonal).replace(".", separator)}″`;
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

function showAuthStatus(message) {
  let status = document.getElementById("auth-status");
  if (!status) {
    status = document.createElement("p");
    status.id = "auth-status";
    status.setAttribute("role", "status");
    document.querySelector(".site-header")?.append(status);
  }
  if (status) status.textContent = message;
}

async function logout() {
  try {
    await apiRequest("/api/logout", { method: "POST" });
  } catch (error) {
    if (error.status !== 401) {
      showAuthStatus(translateText("Не удалось завершить все сессии. Попробуйте ещё раз."));
      return;
    }
  }
  clearToken();
  clearCart();
  updateAuthNav();
  showAuthStatus("");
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
  const description = formatMessage("productDescription", {
    diagonal: formatDiagonal(product.diagonal),
    ram: product.ram,
    battery: product.battery,
  });
  return `<li><article class="card" data-id="${product.id}" data-name="${name}" data-brand="${escapeHtml(product.brand)}" data-price="${product.price}" data-mem="${product.memory}" data-ram="${product.ram}" data-diag="${product.diagonal}">
<img src="images/${escapeHtml(product.image)}" alt="${name}" width="300" height="300" loading="lazy">
<h3>${name}</h3>
<p>${description}</p>
<p class="price">${formatRub(product.price)}</p>
<div class="actions"><a class="btn ghost" href="product.html?id=${product.id}">${translateText("Подробнее")}</a><button class="btn" type="button" data-add>${translateText("В корзину")}</button><button class="btn ghost favorite-button" type="button" data-favorite aria-pressed="${isFavoriteProduct(product.id)}">${translateText(isFavoriteProduct(product.id) ? "Убрать из избранного" : "В избранное")}</button></div>
</article></li>`;
}

async function initProductList() {
  const list = document.querySelector(".cards");
  if (!list) return;
  const status = document.getElementById("catalog-status");
  status.textContent = translations[getLanguage()].loadingCatalog;
  try {
    const [products, brands] = await Promise.all([
      apiRequest("/api/products?limit=100"),
      apiRequest("/api/products/brands"),
    ]);
    catalogProducts = products;
    const brandSelect = document.querySelector('#filter-form select[name="brand"]');
    const selectedBrand = brandSelect.value;
    brandSelect.innerHTML = `<option value="">${translateText("Все")}</option>${brands
      .slice()
      .sort((a, b) => a.localeCompare(b, "ru"))
      .map((brand) => `<option value="${escapeHtml(brand)}">${escapeHtml(brand)}</option>`)
      .join("")}`;
    if (brands.includes(selectedBrand)) brandSelect.value = selectedBrand;
    list.innerHTML = catalogProducts.map(renderProductCard).join("");
    initCatalogFilter();
    initFavoriteButtons();
    status.textContent = "";
  } catch (error) {
    status.textContent = formatMessage("catalogError", { error: translateText(error.message) });
  }
}

function initFavoriteButtons() {
  const list = document.querySelector(".cards");
  if (!list || list.dataset.favoriteHandlerBound) return;
  list.dataset.favoriteHandlerBound = "true";
  list.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("[data-favorite]");
    const card = button?.closest("[data-id]");
    if (!button || !card?.dataset.id) return;
    const favorite = toggleFavoriteProduct(card.dataset.id);
    button.setAttribute("aria-pressed", String(favorite));
    button.textContent = translateText(favorite ? "Убрать из избранного" : "В избранное");
  });
}

/* ---------- Страница товара ---------- */

async function initProductPage() {
  const article = document.getElementById("product");
  if (!article) return;
  const status = document.getElementById("product-status");
  const title = document.getElementById("product-title");
  const addButton = article.querySelector("[data-add]");
  const rawId = new URLSearchParams(location.search).get("id");
  if (!rawId || !/^[1-9]\d*$/.test(rawId)) {
    title.textContent = translations[getLanguage()].productNotFound;
    status.textContent = "";
    addButton.disabled = true;
    return;
  }
  const id = Number(rawId);
  try {
    const product = await apiRequest(`/api/products/${id}`);
    const specs = [
      [translateText("Производитель"), product.brand],
      [translateText("Диагональ экрана"), formatDiagonal(product.diagonal)],
      [translateText("Оперативная память"), formatMessage("ramValue", { value: product.ram })],
      [translateText("Встроенная память"), `${product.memory} ${getLanguage() === "ru" ? "ГБ" : "GB"}`],
      [translateText("Аккумулятор"), formatMessage("batteryValue", { value: product.battery })],
      [translateText("Гарантия"), translations[getLanguage()].warrantyValue],
    ];
    const titleElement = document.querySelector("title");
    titleElement.dataset.i18nOriginal = `${product.name} — Телифон`;
    document.title = `${product.name} — ${translations[getLanguage()].brand}`;
    article.dataset.id = product.id;
    const image = document.getElementById("product-image");
    image.src = `images/${product.image}`;
    image.alt = product.name;
    title.textContent = product.name;
    document.getElementById("product-description").textContent = translateText(product.description);
    document.getElementById("product-specs").innerHTML = specs
      .map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`)
      .join("");
    const price = document.getElementById("price-output");
    price.dataset.priceRub = product.price;
    price.textContent = formatRub(product.price);
    addButton.disabled = false;
  } catch (error) {
    title.textContent = translations[getLanguage()].productNotFound;
    status.textContent = translateText(error.message);
    addButton.disabled = true;
  }
}

/* ---------- Корзина ---------- */

function readCart() {
  try {
    const cart = JSON.parse(localStorage.getItem(CART_KEY));
    return cart && typeof cart === "object" && !Array.isArray(cart) ? cart : {};
  } catch (error) {
    return {};
  }
}

function writeCart(cart) {
  try {
    const value = JSON.stringify(cart);
    if (localStorage.getItem(CART_KEY) !== value) localStorage.setItem(CART_KEY, value);
  } catch (error) {
    showAuthStatus(translateText("Не удалось сохранить корзину."));
  }
}

function countCartItems(cart) {
  return Object.values(cart).reduce((sum, quantity) => sum + Number(quantity || 0), 0);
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
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("[data-add]");
    const card = button?.closest("[data-id]");
    if (!button || !card?.dataset.id || button.disabled) return;
    const id = card.dataset.id;
    const cart = readCart();
    const quantity = Number(cart[id]) || 0;
    if (quantity >= MAX_QUANTITY) {
      button.textContent = translations[getLanguage()].quantityLimit;
      setTimeout(() => {
        button.textContent = translateText("В корзину");
      }, 1800);
      return;
    }
    cart[id] = quantity + 1;
    writeCart(cart);
    renderBadge();
    button.textContent = translateText("Добавлено");
    setTimeout(() => (button.textContent = translateText("В корзину")), 1500);
  });
  document.addEventListener("cart-changed", renderBadge);
  window.addEventListener("storage", (event) => {
    if (event.key === CART_KEY || event.key === null) renderBadge();
  });
  renderBadge();
}

function renderCartRow(product, quantity) {
  const name = escapeHtml(product.name);
  return `<li class="cart-item" data-id="${product.id}" data-price="${product.price}"><img src="images/${escapeHtml(product.image)}" alt="${name}" width="80" height="80"><div><h2>${name}</h2><p>${formatMessage("perItem", { price: formatRub(product.price) })}</p>
<label>${translateText("Количество")}<input type="number" value="${escapeHtml(String(quantity))}" min="1" max="${MAX_QUANTITY}" aria-describedby="quantity-error-${product.id}"></label><p class="error" id="quantity-error-${product.id}" data-quantity-error></p></div><p class="price item-sum"></p><button class="btn ghost" type="button" data-remove>${translateText("Убрать")}</button></li>`;
}

async function initCartPage() {
  const list = document.querySelector(".cart");
  if (!list) return;
  const status = document.getElementById("cart-status");
  const orderStatus = document.getElementById("order-status");
  const orderButton = document.getElementById("order-button");
  const emptyItem = document.getElementById("cart-empty");
  const checkoutForm = document.getElementById("checkout-form");
  let checkoutDetailsLoaded = false;

  function showOrderPrompt() {
    orderStatus.dataset.loginPrompt = "true";
    delete orderStatus.dataset.orderId;
    delete orderStatus.dataset.orderTotalRub;
    orderStatus.textContent = translations[getLanguage()].orderPrompt;
    location.hash = "#login";
  }

  function showOrderConfirmation(orderId, totalRub) {
    delete orderStatus.dataset.loginPrompt;
    orderStatus.dataset.orderId = orderId;
    orderStatus.dataset.orderTotalRub = totalRub;
    orderStatus.textContent = formatMessage("orderPlaced", {
      id: orderId,
      total: formatRub(totalRub),
    });
    const profileLink = document.createElement("a");
    profileLink.href = "profile.html";
    profileLink.textContent = translations[getLanguage()].orderProfileLink;
    orderStatus.append(" ", profileLink);
  }

  function recalculateCart() {
    const cart = {};
    let total = 0;
    let invalidQuantity = false;
    const rows = list.querySelectorAll(".cart-item");
    rows.forEach((row) => {
      const input = row.querySelector("input[type=number]");
      const quantity = Number(input.value);
      const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY;
      const error = row.querySelector("[data-quantity-error]");
      error.textContent = valid ? "" : translations[getLanguage()].quantityInvalid;
      input.setAttribute("aria-invalid", String(!valid));
      if (!valid) {
        invalidQuantity = true;
        row.querySelector(".item-sum").textContent = "";
        return;
      }
      cart[row.dataset.id] = quantity;
      const sum = Number(row.dataset.price) * quantity;
      row.querySelector(".item-sum").textContent = formatRub(sum);
      total += sum;
    });
    if (rows.length === 0) {
      clearCart();
    } else if (!invalidQuantity) {
      writeCart(cart);
    }
    document.dispatchEvent(new Event("cart-changed"));
    document.getElementById("cart-total").textContent = formatRub(total);
    document.getElementById("cart-items").textContent = countCartItems(cart);
    emptyItem.hidden = rows.length !== 0;
    orderButton.disabled = rows.length === 0 || invalidQuantity;
  }

  async function loadCheckoutDetails() {
    if (checkoutDetailsLoaded || !getToken()) return;
    checkoutDetailsLoaded = true;
    try {
      const user = await apiRequest("/api/me");
      if (!checkoutForm.elements.address.value) checkoutForm.elements.address.value = user.address || "";
      if (!checkoutForm.elements.phone.value) checkoutForm.elements.phone.value = user.phone || "";
    } catch (error) {
      if (error.status === 401) {
        clearToken();
        clearCart();
        updateAuthNav();
      } else {
        status.textContent = translateText(error.message);
      }
    }
  }

  async function loadCart() {
    status.textContent = translations[getLanguage()].loading;
    const cart = readCart();
    try {
      const products = await apiRequest("/api/products");
      list.querySelectorAll(".cart-item").forEach((row) => row.remove());
      products
        .filter((product) => cart[product.id])
        .forEach((product) => list.insertAdjacentHTML("beforeend", renderCartRow(product, cart[product.id])));
      status.textContent = "";
      recalculateCart();
      await loadCheckoutDetails();
    } catch (error) {
      status.textContent = translateText(error.message);
      orderButton.disabled = true;
    }
  }

  async function placeOrder() {
    if (orderButton.disabled) return;
    if (!getToken()) {
      showOrderPrompt();
      return;
    }
    const address = checkoutForm.elements.address.value.trim();
    const phone = checkoutForm.elements.phone.value.trim();
    setFieldError(
      checkoutForm,
      "address",
      address.length < 8 ? "Введите адрес доставки." : "",
      [checkoutForm.elements.address]
    );
    setFieldError(
      checkoutForm,
      "phone",
      phone.length < 5 ? "Введите номер телефона." : "",
      [checkoutForm.elements.phone]
    );
    if (address.length < 8 || phone.length < 5) {
      checkoutForm.elements[address.length < 8 ? "address" : "phone"].focus();
      return;
    }
    const rows = Array.from(list.querySelectorAll(".cart-item"));
    const items = rows.map((row) => ({
      product_id: Number(row.dataset.id),
      quantity: Number(row.querySelector("input[type=number]").value),
    }));
    const invalidRow = rows.find((row, index) => {
      const quantity = items[index].quantity;
      return !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY;
    });
    if (invalidRow) {
      invalidRow.querySelector("input[type=number]").focus();
      recalculateCart();
      return;
    }
    orderButton.disabled = true;
    try {
      const order = await apiRequest("/api/orders", {
        method: "POST",
        body: JSON.stringify({ items, address, phone }),
      });
      clearCart();
      await loadCart();
      showOrderConfirmation(order.id, order.total);
    } catch (error) {
      delete orderStatus.dataset.loginPrompt;
      delete orderStatus.dataset.orderId;
      delete orderStatus.dataset.orderTotalRub;
      orderStatus.textContent = translateText(error.message);
      orderButton.disabled = false;
    }
  }

  if (!list.dataset.handlersBound) {
    list.dataset.handlersBound = "true";
    list.addEventListener("input", (event) => {
      if (event.target.matches("input[type=number]")) recalculateCart();
    });
    list.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest("[data-remove]");
      if (!button) return;
      button.closest(".cart-item").remove();
      recalculateCart();
    });
    checkoutForm.addEventListener("submit", (event) => {
      event.preventDefault();
      placeOrder();
    });
  }
  if (!list.dataset.storageHandlerBound) {
    list.dataset.storageHandlerBound = "true";
    window.addEventListener("storage", (event) => {
      if (event.key === CART_KEY || event.key === null) loadCart();
    });
  }
  loadCart();
}

/* ---------- Профиль и заказы ---------- */

function renderOrder(order) {
  const lines = order.items
    .map((item) => `<li>${escapeHtml(item.name)}: ${item.quantity} × ${formatRub(item.price)}</li>`)
    .join("");
  const orderStatus =
    order.status === "new"
      ? translations[getLanguage()].orderStatusNew
      : order.status === "cancelled"
        ? translations[getLanguage()].orderStatusCancelled
        : escapeHtml(order.status);
  const cancelButton =
    order.status === "new"
      ? `<button class="btn ghost" type="button" data-cancel-order="${order.id}">${translations[getLanguage()].cancelOrder}</button>`
      : "";
  const address = order.address
    ? `<p>${translateText("Адрес")}: ${escapeHtml(order.address)}</p>`
    : "";
  const phone = order.phone
    ? `<p>${translateText("Телефон")}: ${escapeHtml(order.phone)}</p>`
    : "";
  return `<li class="order"><h3>${formatMessage("orderHeading", { id: order.id, date: formatDate(order.created_at) })}</h3><p>${translateText("Статус")}: ${orderStatus}</p>${address}${phone}<ul>${lines}</ul><p class="price">${formatRub(order.total)}</p>${cancelButton}</li>`;
}

function renderProfileOrders() {
  const list = document.getElementById("orders-list");
  if (!list) return;
  list.innerHTML = profileOrders.slice(0, visibleOrderCount).map(renderOrder).join("");
  const moreButton = document.getElementById("orders-more");
  if (moreButton) {
    moreButton.hidden = profileOrders.length <= visibleOrderCount;
    moreButton.textContent = translations[getLanguage()].showMore;
  }
}

function initProfileActions() {
  const list = document.getElementById("orders-list");
  const moreButton = document.getElementById("orders-more");
  if (!list) return;
  if (!list.dataset.handlersBound) {
    list.dataset.handlersBound = "true";
    list.addEventListener("click", async (event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest("[data-cancel-order]");
      if (!button) return;
      const orderId = Number(button.dataset.cancelOrder);
      button.disabled = true;
      const status = document.getElementById("profile-status");
      try {
        const result = await apiRequest(`/api/orders/${orderId}/cancel`, { method: "POST" });
        profileOrders = profileOrders.map((order) =>
          order.id === result.id ? { ...order, status: result.status } : order
        );
        renderProfileOrders();
        status.textContent = translations[getLanguage()].orderCanceled;
      } catch (error) {
        status.textContent = translateText(error.message);
        button.disabled = false;
      }
    });
  }
  if (moreButton && !moreButton.dataset.handlerBound) {
    moreButton.dataset.handlerBound = "true";
    moreButton.addEventListener("click", () => {
      visibleOrderCount += PROFILE_ORDER_PAGE_SIZE;
      renderProfileOrders();
    });
  }
}

function showProfilePrompt(status) {
  status.textContent = translations[getLanguage()].profilePrompt + " ";
  const loginLink = document.createElement("a");
  loginLink.href = "#login";
  loginLink.textContent = translations[getLanguage()].login;
  status.append(loginLink);
}

async function initProfilePage() {
  const status = document.getElementById("profile-status");
  if (!status) return;
  const info = document.getElementById("profile-info");
  const ordersBox = document.getElementById("profile-orders");
  initProfileActions();
  info.hidden = true;
  ordersBox.hidden = true;
  if (!getToken()) {
    showProfilePrompt(status);
    return;
  }
  status.textContent = translations[getLanguage()].loading;
  try {
    const [user, orders] = await Promise.all([apiRequest("/api/me"), apiRequest("/api/orders")]);
    document.getElementById("profile-name").textContent = user.name;
    document.getElementById("profile-email").textContent = user.email;
    document.getElementById("profile-address").textContent = user.address || "—";
    document.getElementById("profile-phone").textContent = user.phone || "—";
    profileOrders = orders;
    visibleOrderCount = PROFILE_ORDER_PAGE_SIZE;
    renderProfileOrders();
    document.getElementById("orders-empty").hidden = orders.length !== 0;
    status.textContent = "";
    info.hidden = false;
    ordersBox.hidden = false;
  } catch (error) {
    if (error.status === 401) {
      clearToken();
      clearCart();
      updateAuthNav();
      showProfilePrompt(status);
    } else {
      status.textContent = translateText(error.message);
    }
  }
}

function initPasswordForm() {
  const form = document.getElementById("change-password-form");
  if (!form || form.dataset.handlersBound) return;
  form.dataset.handlersBound = "true";
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = document.getElementById("profile-status");
    const currentPassword = form.elements.current_password.value;
    const newPassword = form.elements.new_password.value;
    if (!currentPassword || newPassword.length < 8) {
      status.textContent = translateText(
        !currentPassword ? "Введите текущий пароль." : "Пароль: не меньше 8 символов."
      );
      return;
    }
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      await apiRequest("/api/me/password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      clearToken();
      clearCart();
      updateAuthNav();
      document.getElementById("profile-info").hidden = true;
      document.getElementById("profile-orders").hidden = true;
      status.textContent = translations[getLanguage()].passwordChanged;
      form.reset();
    } catch (error) {
      status.textContent = translateText(error.message);
    } finally {
      submitButton.disabled = false;
    }
  });
}

updateAuthNav();
initAuthForm("login");
initAuthForm("register");
initCartCounter();
initProductList();
initProductPage();
initCartPage();
initProfilePage();
initPasswordForm();
document.addEventListener("auth-changed", initProfilePage);
document.addEventListener("language-changed", () => {
  updateAuthNav();
  const priceOutput = document.getElementById("price-output");
  if (priceOutput && priceOutput.dataset.priceRub) {
    priceOutput.textContent = formatRub(Number(priceOutput.dataset.priceRub));
  }
  if (document.querySelector(".cart")) initCartPage();
  const orderStatus = document.getElementById("order-status");
  if (orderStatus && orderStatus.dataset.loginPrompt === "true") {
    orderStatus.textContent = translations[getLanguage()].orderPrompt;
  } else if (orderStatus && orderStatus.dataset.orderId) {
    const orderId = orderStatus.dataset.orderId;
    const total = Number(orderStatus.dataset.orderTotalRub);
    orderStatus.textContent = formatMessage("orderPlaced", { id: orderId, total: formatRub(total) });
    const profileLink = document.createElement("a");
    profileLink.href = "profile.html";
    profileLink.textContent = translations[getLanguage()].orderProfileLink;
    orderStatus.append(" ", profileLink);
  }
  if (document.querySelector(".cards")) initProductList();
  if (document.getElementById("product")) initProductPage();
  if (document.getElementById("profile-status")) initProfilePage();
});
