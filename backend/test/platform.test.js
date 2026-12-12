import { describe, it, expect, vi } from "vitest";
import mongoose from "mongoose";
import { useDatabase, makeProduct, request, app } from "./helpers.js";
import Product from "../src/models/Product.js";

useDatabase();

describe("health check", () => {
  it("reports the database as up", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, db: "up" });
  });

  it("returns 503 when the database can't be reached", async () => {
    const ping = vi.spyOn(mongoose.connection.db, "command").mockRejectedValueOnce(new Error("querySrv ENOTFOUND"));
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, db: "down" });
    ping.mockRestore();
  });
});

describe("headers", () => {
  it("sends security headers and a request id, and hides the framework", async () => {
    const res = await request(app).get("/api/products");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["strict-transport-security"]).toBeDefined();
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("hides internal errors behind a 500 that quotes the request id", async () => {
    const find = vi.spyOn(Product, "findOne").mockRejectedValueOnce(new Error("secret internals"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(app).get("/api/products/anything");
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Something went wrong", requestId: res.headers["x-request-id"] });
    expect(quiet).toHaveBeenCalledWith(`[${res.headers["x-request-id"]}]`, expect.any(Error));
    find.mockRestore();
    quiet.mockRestore();
  });
});

describe("product paging", () => {
  it("pages in the database with a stable order and reports the total", async () => {
    for (let i = 0; i < 5; i++) await makeProduct({ variants: [{ size: "A4", priceCents: 2000 + i * 100, stock: 1 }] });
    const page = (n) => request(app).get(`/api/products?sort=price-asc&limit=2&page=${n}`);

    const [p1, p2, p3] = await Promise.all([page(1), page(2), page(3)]);
    expect(p1.headers["x-total-count"]).toBe("5");
    expect(p1.body.map((p) => p.fromPriceCents)).toEqual([2000, 2100]);
    expect(p2.body.map((p) => p.fromPriceCents)).toEqual([2200, 2300]);
    expect(p3.body.map((p) => p.fromPriceCents)).toEqual([2400]);
  });

  it("returns everything without a limit, and caps the page size", async () => {
    for (let i = 0; i < 3; i++) await makeProduct();
    expect((await request(app).get("/api/products")).body).toHaveLength(3);
    const res = await request(app).get("/api/products?limit=100000");
    expect(res.body).toHaveLength(3);
    expect(res.headers["x-total-count"]).toBe("3");
  });

  it("sorts by the cheapest size, not the first one", async () => {
    await makeProduct({ name: "Cheap A3", variants: [{ size: "A4", priceCents: 5000, stock: 1 }, { size: "A3", priceCents: 1000, stock: 1 }] });
    await makeProduct({ name: "Middle", variants: [{ size: "A4", priceCents: 3000, stock: 1 }] });
    const res = await request(app).get("/api/products?sort=price-asc");
    expect(res.body.map((p) => p.name)).toEqual(["Cheap A3", "Middle"]);
  });
});
