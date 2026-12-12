import { describe, it, expect } from "vitest";
import { useDatabase, makeProduct, item, request, app } from "./helpers.js";

useDatabase();

const quote = (items, province) => request(app).post("/api/cart/quote").send({ items, province });

describe("cart pricing (POST /api/cart/quote)", () => {
  it("prices from the database and ignores any price the client sends", async () => {
    const p = await makeProduct();
    const res = await quote([{ ...item(p, "A4"), priceCents: 1, unitPriceCents: 1 }], "NS");
    expect(res.status).toBe(200);
    expect(res.body.lines[0].unitPriceCents).toBe(2500);
    expect(res.body.subtotalCents).toBe(2500);
  });

  it("charges $8 shipping under $75 and taxes subtotal + shipping (NS 14%)", async () => {
    const p = await makeProduct();
    const res = await quote([item(p, "A4")], "NS");
    // 2500 + 800 shipping = 3300; 14% of 3300 = 462
    expect(res.body).toMatchObject({ subtotalCents: 2500, shippingCents: 800, taxCents: 462, totalCents: 3762 });
  });

  it("ships free from exactly $75", async () => {
    const p = await makeProduct();
    const res = await quote([item(p, "A4", 3)], "ON"); // 3 x 2500 = 7500
    expect(res.body.shippingCents).toBe(0);
    expect(res.body.taxCents).toBe(975); // 13% of 7500
    expect(res.body.totalCents).toBe(8475);
  });

  it("rounds Quebec's 14.975% to the nearest cent", async () => {
    const p = await makeProduct();
    const res = await quote([item(p, "A4")], "QC");
    expect(res.body.taxCents).toBe(494); // 3300 x 0.14975 = 494.175
  });

  it("leaves tax out until a province is chosen", async () => {
    const p = await makeProduct();
    const res = await quote([item(p, "A4")]);
    expect(res.body.taxCents).toBeNull();
    expect(res.body.totalCents).toBe(3300);
  });

  it("merges duplicate lines for the same size", async () => {
    const p = await makeProduct();
    const res = await quote([item(p, "A4", 2), item(p, "A4", 3)], "NS");
    expect(res.body.lines).toHaveLength(1);
    expect(res.body.lines[0].qty).toBe(5);
  });

  it("flags lines that are sold out or short on stock", async () => {
    const p = await makeProduct();
    await p.updateOne({ $set: { "variants.0.stock": 0 } }); // A4 sold out
    const res = await quote([item(p, "A4"), item(p, "A2", 2)], "NS"); // only 1 A2 left
    expect(res.body.problems.map((x) => x.message)).toEqual([
      `${p.name} (A4) is sold out.`,
      `Only 1 left of ${p.name} (A2).`,
    ]);
  });

  it("flags products that were taken off sale", async () => {
    const p = await makeProduct({ active: false });
    const res = await quote([item(p, "A4")], "NS");
    expect(res.body.lines).toHaveLength(0);
    expect(res.body.problems[0].message).toMatch(/no longer available/);
  });

  it("rejects bad input with a 400", async () => {
    const p = await makeProduct();
    expect((await quote([item(p, "A4", 11)], "NS")).status).toBe(400); // max 10 per line
    expect((await quote([item(p, "A4", 0)], "NS")).status).toBe(400);
    expect((await quote([{ productId: "nope", variantId: "nope", qty: 1 }], "NS")).status).toBe(400);
    expect((await quote([item(p, "A4")], "XX")).status).toBe(400); // unknown province
  });
});
