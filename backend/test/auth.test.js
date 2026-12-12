import { describe, it, expect } from "vitest";
import { useDatabase, signUp, demoUser, makeProduct, request, app } from "./helpers.js";
import User from "../src/models/User.js";
import Order from "../src/models/Order.js";

useDatabase();

describe("auth", () => {
  it("signs up with an httpOnly cookie and never returns the password hash", async () => {
    const res = await request(app).post("/api/auth/signup").send({ email: "New@Example.com", password: "correct-horse-1" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: "new@example.com", role: "customer", isDemo: false });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    const cookie = res.headers["set-cookie"][0];
    expect(cookie).toMatch(/^token=/);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it("rejects a duplicate email, a bad email and a short password", async () => {
    await signUp("taken@example.com");
    const signup = (body) => request(app).post("/api/auth/signup").send(body);
    expect((await signup({ email: "taken@example.com", password: "correct-horse-1" })).status).toBe(409);
    expect((await signup({ email: "not-an-email", password: "correct-horse-1" })).status).toBe(400);
    expect((await signup({ email: "short@example.com", password: "1234567" })).status).toBe(400);
  });

  it("logs in with the right password only", async () => {
    await signUp("login@example.com");
    const login = (password) => request(app).post("/api/auth/login").send({ email: "login@example.com", password });
    expect((await login("wrong-password")).status).toBe(401);
    expect((await login("correct-horse-1")).status).toBe(200);
  });

  it("protects /me and returns the user once logged in", async () => {
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    const agent = await signUp("me@example.com");
    const res = await agent.get("/api/auth/me");
    expect(res.status).toBe(200);
    expect(res.body.email).toBe("me@example.com");
  });

  it("rejects a forged token", async () => {
    const res = await request(app).get("/api/auth/me").set("Cookie", "token=eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOiJ4In0.bad");
    expect(res.status).toBe(401);
  });

  it("makes an account admin only through ADMIN_EMAILS", async () => {
    const owner = await signUp("owner@tidewater.test");
    expect((await owner.get("/api/auth/me")).body.role).toBe("admin");
    // Sending a role in the body does nothing.
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ email: "sneaky@example.com", password: "correct-horse-1", role: "admin" });
    expect(res.body.role).toBe("customer");
  });

  it("creates a throwaway demo account with two past orders, and logout wipes it", async () => {
    await makeProduct({ featured: true });
    await makeProduct({ featured: true });
    const agent = await demoUser();
    const me = (await agent.get("/api/auth/me")).body;
    expect(me.isDemo).toBe(true);
    expect(me.expiresAt).toBeTruthy();
    expect((await agent.get("/api/orders")).body).toHaveLength(2);

    expect((await agent.post("/api/auth/logout")).status).toBe(204);
    expect(await User.exists({ _id: me.id })).toBeNull();
    expect(await Order.countDocuments({ userId: me.id })).toBe(0);
  });
});
