import { describe, it, expect } from "vitest";
import { useDatabase, makeProduct, item, ADDRESS, signUp, demoUser, admin, request, app } from "./helpers.js";
import Product from "../src/models/Product.js";

useDatabase();

const NEW_POSTER = {
  name: "Harbour Fog",
  collectionName: "Tides",
  art: { style: "waves", seed: 42, palette: ["#0b1d2e", "#3d5a80", "#e0fbfc"] },
  variants: [{ size: "A4", priceCents: 2800, stock: 12 }],
};

describe("admin permissions", () => {
  it("keeps visitors and customers out of the admin API", async () => {
    expect((await request(app).get("/api/admin/stats")).status).toBe(401);
    const customer = await signUp();
    expect((await customer.get("/api/admin/stats")).status).toBe(403);
    expect((await customer.get("/api/admin/orders")).status).toBe(403);
    expect((await customer.post("/api/admin/products").send(NEW_POSTER)).status).toBe(403);
  });

  it("lets the demo admin look around but not change anything", async () => {
    const p = await makeProduct({ featured: true });
    await makeProduct({ featured: true });
    const demo = await demoUser();
    expect((await demo.get("/api/admin/stats")).status).toBe(200);
    expect((await demo.get("/api/admin/products")).status).toBe(200);

    const writes = [
      demo.post("/api/admin/products").send(NEW_POSTER),
      demo.patch(`/api/admin/products/${p._id}`).send({ name: "Renamed" }),
    ];
    for (const res of await Promise.all(writes)) {
      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/read-only/);
    }
    expect((await Product.findById(p._id)).name).toBe(p.name);
  });
});

describe("admin products", () => {
  it("creates a poster with a unique slug", async () => {
    const owner = await admin();
    const first = await owner.post("/api/admin/products").send(NEW_POSTER);
    const second = await owner.post("/api/admin/products").send(NEW_POSTER);
    expect(first.status).toBe(201);
    expect(first.body.slug).toBe("harbour-fog");
    expect(second.body.slug).toBe("harbour-fog-2");
  });

  it("validates new posters", async () => {
    const owner = await admin();
    const bad = [
      { ...NEW_POSTER, art: { ...NEW_POSTER.art, palette: ["red", "green", "blue"] } },
      { ...NEW_POSTER, variants: [{ size: "A4", priceCents: 2800, stock: 1 }, { size: "A4", priceCents: 3000, stock: 1 }] },
      { ...NEW_POSTER, variants: [{ size: "A4", priceCents: 50, stock: 1 }] },
    ];
    for (const body of bad) expect((await owner.post("/api/admin/products").send(body)).status).toBe(400);
  });

  it("keeps variant ids stable when prices and stock are edited, so existing carts still work", async () => {
    const p = await makeProduct();
    const cartLine = item(p, "A4");
    const owner = await admin();
    const res = await owner.patch(`/api/admin/products/${p._id}`).send({
      variants: [
        { size: "A4", priceCents: 3000, stock: 7 },
        { size: "A3", priceCents: 4000, stock: 5 },
        { size: "A2", priceCents: 6000, stock: 1 },
      ],
    });
    expect(res.status).toBe(200);
    const a4 = res.body.variants.find((v) => v.size === "A4");
    expect(a4._id).toBe(cartLine.variantId);

    const quote = await request(app).post("/api/cart/quote").send({ items: [cartLine], province: "NS" });
    expect(quote.body.lines[0].unitPriceCents).toBe(3000);
  });
});

describe("admin dashboard", () => {
  it("counts revenue from paid and shipped orders but not cancelled ones", async () => {
    const p = await makeProduct();
    const customer = await signUp();
    const kept = (await customer.post("/api/orders").send({ items: [item(p, "A3", 2)], shippingAddress: ADDRESS })).body;
    const cancelled = (await customer.post("/api/orders").send({ items: [item(p, "A4")], shippingAddress: ADDRESS })).body;
    const owner = await admin();
    await owner.patch(`/api/admin/orders/${cancelled._id}`).send({ status: "cancelled" });

    const { body } = await owner.get("/api/admin/stats");
    expect(body.last30).toMatchObject({ orders: 1, units: 2, revenueCents: kept.totalCents });
    expect(body.toFulfil).toBe(1);
    expect(body.days).toHaveLength(14);
    expect(body.days.at(-1).revenueCents).toBe(kept.totalCents);
    expect(body.lowStock.map((r) => r.size)).toContain("A2"); // stock 1
  });
});
