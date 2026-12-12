import mongoose from "mongoose";
import request from "supertest";
import { beforeAll, afterAll, beforeEach, inject } from "vitest";
import app from "../src/app.js";
import Product from "../src/models/Product.js";

// Connects to the in-memory database for this file and empties it before
// every test, so each test sets up exactly the data it needs.
export function useDatabase() {
  beforeAll(async () => {
    await mongoose.connect(inject("mongoUri"));
    await Promise.all(Object.values(mongoose.models).map((m) => m.init())); // build indexes (text search, unique)
  });
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
  });
  afterAll(() => mongoose.disconnect());
}

let n = 0;
// A poster with three sizes. Prices and stock are explicit so the expected
// totals in each test are easy to check by hand.
export function makeProduct(overrides = {}) {
  n++;
  return Product.create({
    slug: `test-poster-${n}`,
    name: `Test Poster ${n}`,
    collectionName: "Tides",
    art: { style: "waves", seed: n, palette: ["#112233", "#445566", "#778899"] },
    variants: [
      { size: "A4", priceCents: 2500, stock: 10 },
      { size: "A3", priceCents: 4000, stock: 5 },
      { size: "A2", priceCents: 6000, stock: 1 },
    ],
    ...overrides,
  });
}

export const variant = (product, size) => product.variants.find((v) => v.size === size);

export const item = (product, size, qty = 1) => ({
  productId: String(product._id),
  variantId: String(variant(product, size)._id),
  qty,
});

export const ADDRESS = {
  name: "Test Shopper",
  line1: "923 Robie St",
  city: "Halifax",
  province: "NS",
  postalCode: "B3H 3C3",
};

let u = 0;
// A logged-in agent (keeps the auth cookie between requests).
export async function signUp(email = `shopper${++u}@example.com`) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/signup").send({ email, password: "correct-horse-1" });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

export const admin = () => signUp("owner@tidewater.test");

export async function demoUser() {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/demo");
  if (res.status !== 201) throw new Error(`demo failed: ${res.status}`);
  return agent;
}

export async function stockOf(product, size) {
  const fresh = await Product.findById(product._id).lean();
  return fresh.variants.find((v) => v.size === size).stock;
}

export { app, request };
