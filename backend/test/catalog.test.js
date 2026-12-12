import { describe, it, expect } from "vitest";
import { useDatabase, makeProduct, request, app } from "./helpers.js";
import { seedCatalogIfEmpty, catalogProducts } from "../src/lib/catalog.js";
import Product from "../src/models/Product.js";
import Order from "../src/models/Order.js";

useDatabase();

const get = (path) => request(app).get(path);

describe("storefront catalog", () => {
  it("lists only posters that are on sale", async () => {
    await makeProduct({ name: "On Sale" });
    await makeProduct({ name: "Hidden", active: false });
    const res = await get("/api/products");
    expect(res.body.map((p) => p.name)).toEqual(["On Sale"]);
    expect((await get("/api/products/test-poster-hidden")).status).toBe(404);
  });

  it("filters by collection, searches by text and sorts by price", async () => {
    await makeProduct({ name: "Cheap Bauhaus", collectionName: "Bauhaus", variants: [{ size: "A4", priceCents: 1500, stock: 1 }] });
    await makeProduct({ name: "Pricey Sunset", collectionName: "Sunsets", variants: [{ size: "A4", priceCents: 9000, stock: 1 }] });
    await makeProduct({ name: "Middle Sunset", collectionName: "Sunsets", variants: [{ size: "A4", priceCents: 4000, stock: 1 }] });

    expect((await get("/api/products?collection=Sunsets")).body.map((p) => p.name).sort()).toEqual(["Middle Sunset", "Pricey Sunset"]);
    expect((await get("/api/products?q=bauhaus")).body.map((p) => p.name)).toEqual(["Cheap Bauhaus"]);
    expect((await get("/api/products?sort=price-asc")).body.map((p) => p.fromPriceCents)).toEqual([1500, 4000, 9000]);
    expect((await get("/api/products?sort=price-desc")).body.map((p) => p.fromPriceCents)).toEqual([9000, 4000, 1500]);
  });

  it("summarises stock for product cards", async () => {
    await makeProduct({ name: "Low", variants: [{ size: "A4", priceCents: 2500, stock: 2 }] });
    await makeProduct({ name: "Gone", variants: [{ size: "A4", priceCents: 2500, stock: 0 }] });
    const byName = Object.fromEntries((await get("/api/products")).body.map((p) => [p.name, p]));
    expect(byName.Low).toMatchObject({ inStock: true, lowStock: true });
    expect(byName.Gone).toMatchObject({ inStock: false, lowStock: false });
  });
});

describe("catalog sync on startup", () => {
  it("seeds a fresh database and never overwrites admin edits", async () => {
    process.env.SEED_SAMPLE_ORDERS = "false";
    await seedCatalogIfEmpty();
    const total = catalogProducts().length;
    expect(await Product.countDocuments()).toBe(total);
    expect(await Order.countDocuments()).toBe(0);

    // An admin edits a poster's stock; the next deploy must keep it.
    const first = await Product.findOne();
    await Product.updateOne({ _id: first._id }, { $set: { "variants.0.stock": 999 } });
    await seedCatalogIfEmpty();
    expect(await Product.countDocuments()).toBe(total);
    expect((await Product.findById(first._id)).variants[0].stock).toBe(999);
  });

  it("adds sample orders for the dashboard once", async () => {
    delete process.env.SEED_SAMPLE_ORDERS;
    await seedCatalogIfEmpty();
    const count = await Order.countDocuments({ sample: true });
    expect(count).toBeGreaterThan(0);
    await seedCatalogIfEmpty();
    expect(await Order.countDocuments({ sample: true })).toBe(count);
  });
});
