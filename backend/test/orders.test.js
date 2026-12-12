import { describe, it, expect } from "vitest";
import { useDatabase, makeProduct, item, ADDRESS, signUp, demoUser, admin, stockOf, request, app } from "./helpers.js";

useDatabase();

const order = (agent, items, address = ADDRESS) => agent.post("/api/orders").send({ items, shippingAddress: address });

describe("placing orders (POST /api/orders)", () => {
  it("needs a logged-in customer", async () => {
    const p = await makeProduct();
    expect((await order(request(app), [item(p, "A4")])).status).toBe(401);
  });

  it("creates the order with server-side totals and takes the stock", async () => {
    const p = await makeProduct();
    const agent = await signUp();
    const res = await order(agent, [item(p, "A4", 2), item(p, "A3")]);
    expect(res.status).toBe(201);
    // 2 x 2500 + 4000 = 9000, free shipping, 14% NS tax = 1260
    expect(res.body).toMatchObject({ status: "paid", subtotalCents: 9000, shippingCents: 0, taxCents: 1260, totalCents: 10260 });
    expect(res.body.number).toMatch(/^TW-[2-9A-HJ-NP-Z]{6}$/);
    expect(await stockOf(p, "A4")).toBe(8);
    expect(await stockOf(p, "A3")).toBe(4);
  });

  it("validates the Canadian postal code", async () => {
    const p = await makeProduct();
    const agent = await signUp();
    const res = await order(agent, [item(p, "A4")], { ...ADDRESS, postalCode: "12345" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/postal code/);
    expect((await order(agent, [item(p, "A4")], { ...ADDRESS, postalCode: "b3h3c3" })).status).toBe(201); // lower case, no space
  });

  it("refuses an order for more than is in stock and takes nothing", async () => {
    const p = await makeProduct();
    const agent = await signUp();
    const res = await order(agent, [item(p, "A4"), item(p, "A2", 2)]); // only 1 A2
    expect(res.status).toBe(409);
    expect(await stockOf(p, "A4")).toBe(10);
    expect(await stockOf(p, "A2")).toBe(1);
  });

  it("sells the last poster to exactly one of two shoppers who check out at the same time", async () => {
    const p = await makeProduct();
    const [a, b] = await Promise.all([signUp(), signUp()]);
    const results = await Promise.all([order(a, [item(p, "A2")]), order(b, [item(p, "A2")])]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(p, "A2")).toBe(0);
  });

  it("puts back the stock already taken when a later line in the same order fails", async () => {
    const p = await makeProduct();
    const q = await makeProduct();
    const [a, b] = await Promise.all([signUp(), signUp()]);
    // b's order takes p A4 first, then fails on q A2 if a got there first.
    // Whatever the timing, no stock may leak: everything sold is accounted for.
    const [ra, rb] = await Promise.all([order(a, [item(q, "A2")]), order(b, [item(p, "A4", 3), item(q, "A2")])]);
    const sold = [ra, rb].filter((r) => r.status === 201).length;
    expect(sold).toBe(1);
    expect(await stockOf(q, "A2")).toBe(0);
    expect(await stockOf(p, "A4")).toBe(rb.status === 201 ? 7 : 10);
  });

  it("lets demo visitors order without using up real stock", async () => {
    const p = await makeProduct({ featured: true });
    await makeProduct({ featured: true });
    const agent = await demoUser();
    const res = await order(agent, [item(p, "A2")]);
    expect(res.status).toBe(201);
    expect(res.body.demo).toBe(true);
    expect(await stockOf(p, "A2")).toBe(1);
  });
});

describe("order history", () => {
  it("shows customers only their own orders", async () => {
    const p = await makeProduct();
    const [a, b] = await Promise.all([signUp(), signUp()]);
    const placed = (await order(a, [item(p, "A4")])).body;

    expect((await a.get("/api/orders")).body.map((o) => o._id)).toEqual([placed._id]);
    expect((await a.get(`/api/orders/${placed._id}`)).status).toBe(200);
    expect((await b.get("/api/orders")).body).toEqual([]);
    expect((await b.get(`/api/orders/${placed._id}`)).status).toBe(404);
    expect((await b.get("/api/orders/not-an-id")).status).toBe(404);
  });
});

describe("cancelling and shipping (admin)", () => {
  it("cancelling puts the stock back, and a finished order can't change again", async () => {
    const p = await makeProduct();
    const customer = await signUp();
    const placed = (await order(customer, [item(p, "A3", 2)])).body;
    expect(await stockOf(p, "A3")).toBe(3);

    const owner = await admin();
    const res = await owner.patch(`/api/admin/orders/${placed._id}`).send({ status: "cancelled" });
    expect(res.status).toBe(200);
    expect(await stockOf(p, "A3")).toBe(5);

    // Cancelling twice would restock twice; it must be refused.
    expect((await owner.patch(`/api/admin/orders/${placed._id}`).send({ status: "cancelled" })).status).toBe(409);
    expect((await owner.patch(`/api/admin/orders/${placed._id}`).send({ status: "fulfilled" })).status).toBe(409);
    expect(await stockOf(p, "A3")).toBe(5);
  });

  it("marks an order shipped without touching stock", async () => {
    const p = await makeProduct();
    const placed = (await order(await signUp(), [item(p, "A4")])).body;
    const res = await (await admin()).patch(`/api/admin/orders/${placed._id}`).send({ status: "fulfilled" });
    expect(res.body.status).toBe("fulfilled");
    expect(await stockOf(p, "A4")).toBe(9);
  });
});
