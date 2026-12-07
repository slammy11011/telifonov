(function (root) {
  "use strict";

  function mergeOrderItems(items, maxQty) {
    if (!Array.isArray(items)) throw new TypeError("items must be an array.");
    if (items.length > 50) throw new RangeError("items must contain at most 50 rows.");
    if (!Number.isInteger(maxQty) || maxQty < 1 || maxQty > 20) {
      throw new RangeError("maxQty must be an integer from 1 to 20.");
    }

    const quantities = new Map();
    items.forEach((item) => {
      if (!item || !Number.isSafeInteger(item.productId) || item.productId < 1) {
        throw new TypeError("productId must be a positive safe integer.");
      }
      if (!Number.isInteger(item.quantity) || item.quantity < -5 || item.quantity > 100) {
        throw new RangeError("quantity must be an integer from -5 to 100.");
      }
      quantities.set(
        item.productId,
        (quantities.get(item.productId) || 0) + item.quantity
      );
    });

    return [...quantities]
      .filter(([, quantity]) => quantity >= 1 && quantity <= maxQty)
      .sort(([left], [right]) => left - right)
      .map(([productId, quantity]) => ({ productId, quantity }));
  }

  function filterPhones(phones, filters) {
    if (!Array.isArray(phones)) throw new TypeError("phones must be an array.");
    if (!filters || typeof filters !== "object") throw new TypeError("filters must be an object.");

    const query = String(filters.query || "").toLocaleLowerCase("ru");
    const brand = filters.brand || "";
    const min = filters.min == null ? null : filters.min;
    const max = filters.max == null ? null : filters.max;
    const memory = new Set(filters.memory || []);
    const ram = new Set(filters.ram || []);
    const diagonal = filters.diagonal || "";
    const sort = filters.sort || "price-asc";

    if ((min !== null && !Number.isFinite(min)) || (max !== null && !Number.isFinite(max))) {
      throw new TypeError("min and max must be finite numbers or null.");
    }
    if (min !== null && max !== null && min > max) return [];
    if (!["", "s", "m", "l"].includes(diagonal)) throw new RangeError("Invalid diagonal filter.");
    if (!["price-asc", "price-desc", "name"].includes(sort)) throw new RangeError("Invalid sort mode.");

    const matchesDiagonal = (value) => {
      if (diagonal === "s") return value < 6.3;
      if (diagonal === "m") return value >= 6.3 && value <= 6.7;
      if (diagonal === "l") return value > 6.7;
      return true;
    };

    const result = phones.filter((phone) => {
      const name = String(phone.name).toLocaleLowerCase("ru");
      return (
        name.includes(query) &&
        (!brand || phone.brand === brand) &&
        (min === null || phone.price >= min) &&
        (max === null || phone.price <= max) &&
        (memory.size === 0 || memory.has(phone.memory)) &&
        (ram.size === 0 || ram.has(phone.ram)) &&
        matchesDiagonal(phone.diagonal)
      );
    });

    if (sort === "name") {
      return result.sort((left, right) => String(left.name).localeCompare(String(right.name), "ru"));
    }
    return result.sort((left, right) =>
      sort === "price-desc" ? right.price - left.price : left.price - right.price
    );
  }

  const assignments = { mergeOrderItems, filterPhones };
  if (typeof module !== "undefined" && module.exports) module.exports = assignments;
  root.mergeOrderItems = mergeOrderItems;
  root.filterPhones = filterPhones;
})(typeof globalThis !== "undefined" ? globalThis : this);
