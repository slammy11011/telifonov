"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { mergeOrderItems, filterPhones } = require("../tasks/javascript-assignments.js");

test("mergeOrderItems combines duplicate product rows and sorts by numeric ID", () => {
  assert.deepEqual(
    mergeOrderItems(
      [
        { productId: 10, quantity: 1 },
        { productId: 2, quantity: 5 },
        { productId: 2, quantity: 3 },
      ],
      20
    ),
    [
      { productId: 2, quantity: 8 },
      { productId: 10, quantity: 1 },
    ]
  );
});

test("mergeOrderItems excludes totals outside the allowed range without mutating input", () => {
  const items = [
    { productId: 1, quantity: 15 },
    { productId: 1, quantity: 10 },
    { productId: 2, quantity: -2 },
    { productId: 2, quantity: 3 },
    { productId: 3, quantity: 20 },
  ];
  const original = JSON.stringify(items);
  assert.deepEqual(mergeOrderItems(items, 20), [{ productId: 2, quantity: 1 }, { productId: 3, quantity: 20 }]);
  assert.equal(JSON.stringify(items), original);
});

test("mergeOrderItems validates the declared limits", () => {
  assert.throws(() => mergeOrderItems([], 0), RangeError);
  assert.throws(() => mergeOrderItems([{ productId: 1, quantity: 101 }], 20), RangeError);
  assert.throws(() => mergeOrderItems([{ productId: 0, quantity: 1 }], 20), TypeError);
});

const phones = [
  { id: 1, name: "Samsung Galaxy", brand: "Samsung", price: 29990, memory: 128, ram: 8, diagonal: 6.2 },
  { id: 2, name: "Apple iPhone", brand: "Apple", price: 69990, memory: 256, ram: 8, diagonal: 6.7 },
  { id: 3, name: "Oppo Find", brand: "Oppo", price: 49990, memory: 256, ram: 12, diagonal: 6.78 },
];

test("filterPhones matches exact brand and case-insensitive name", () => {
  assert.deepEqual(
    filterPhones(phones, {
      query: "GALAXY",
      brand: "Samsung",
      min: null,
      max: null,
      memory: [],
      ram: [],
      diagonal: "",
      sort: "price-asc",
    }).map((phone) => phone.id),
    [1]
  );
});

test("filterPhones combines numeric filters and diagonal boundaries", () => {
  const result = filterPhones(phones, {
    query: "",
    brand: "",
    min: 30000,
    max: 70000,
    memory: [256],
    ram: [8, 12],
    diagonal: "m",
    sort: "price-desc",
  });
  assert.deepEqual(result.map((phone) => phone.id), [2]);
});

test("filterPhones returns no results when the price range is inverted", () => {
  assert.deepEqual(
    filterPhones(phones, {
      query: "",
      brand: "",
      min: 80000,
      max: 10000,
      memory: [],
      ram: [],
      diagonal: "",
      sort: "price-asc",
    }),
    []
  );
});

test("filterPhones sorts by Russian name without mutating the source array", () => {
  const source = phones.slice();
  const before = JSON.stringify(source);
  const result = filterPhones(source, {
    query: "",
    brand: "",
    min: null,
    max: null,
    memory: [],
    ram: [],
    diagonal: "",
    sort: "name",
  });
  assert.deepEqual(result.map((phone) => phone.id), [2, 3, 1]);
  assert.equal(JSON.stringify(source), before);
  assert.notEqual(result, source);
});
