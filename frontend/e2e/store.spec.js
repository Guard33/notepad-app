import { test, expect } from "@playwright/test";

// Each test signs up its own account, so tests don't depend on each other.
const uid = () => Math.random().toString(36).slice(2, 8);
const PASSWORD = "correct-horse-1";
const dollars = (cents) => `$${(cents / 100).toFixed(2)}`;

async function signUp(page, email = `shopper-${uid()}@example.com`) {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
}

// A poster with at least `min` of the given size in stock, read from the API.
async function posterInStock(request, size, min = 2) {
  const list = await (await request.get("/api/products")).json();
  for (const p of list.filter((x) => x.inStock)) {
    const { product } = await (await request.get(`/api/products/${p.slug}`)).json();
    const v = product.variants.find((x) => x.size === size);
    if (v && v.stock >= min) return { product, variant: v };
  }
  throw new Error(`no poster with ${min}+ ${size} in stock`);
}

const stockNow = async (request, slug, size) =>
  (await (await request.get(`/api/products/${slug}`)).json()).product.variants.find((v) => v.size === size).stock;

async function fillAddress(page) {
  await page.getByLabel("Full name").fill("Test Shopper");
  await page.getByLabel("Address", { exact: true }).fill("923 Robie St");
  await page.getByLabel("City").fill("Halifax");
  await page.getByLabel("Province / territory").selectOption("NS");
  await page.getByLabel("Postal code").fill("B3H 3C3");
}

test("a customer buys a poster and the stock goes down", async ({ page, request }) => {
  const { product, variant } = await posterInStock(request, "A3");
  await signUp(page);

  await page.goto(`/p/${product.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(product.name);
  await page.locator("label").filter({ hasText: /^A3/ }).click();
  await page.getByRole("button", { name: "Increase quantity" }).click(); // qty 2
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added to your cart." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cart, 2 items" })).toBeVisible();

  await page.getByRole("link", { name: "View cart" }).click();
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
  await page.getByRole("link", { name: "Check out" }).click();

  await fillAddress(page);
  // The total on the button is the server's quote: 2 x price, shipping rule, NS 14% tax.
  const subtotal = variant.priceCents * 2;
  const shipping = subtotal >= 7500 ? 0 : 800;
  const total = subtotal + shipping + Math.round((subtotal + shipping) * 0.14);
  const place = page.getByRole("button", { name: `Place order · ${dollars(total)}` });
  await expect(place).toBeEnabled();
  await place.click();

  await expect(page.getByText("Thanks, your order is in.")).toBeVisible();
  const number = (await page.getByRole("heading", { level: 1 }).textContent()).replace("Order ", "").trim();
  expect(number).toMatch(/^TW-/);
  expect(await stockNow(request, product.slug, "A3")).toBe(variant.stock - 2);

  // The cart is emptied and the order shows in the history.
  await expect(page.getByRole("link", { name: "Cart, 0 items" })).toBeVisible();
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your orders" })).toBeVisible();
  await expect(page.getByText(number)).toBeVisible();
});

test("checkout refuses an invalid postal code", async ({ page, request }) => {
  const { product } = await posterInStock(request, "A4");
  await signUp(page);
  await page.goto(`/p/${product.slug}`);
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.goto("/checkout");
  await fillAddress(page);
  await page.getByLabel("Postal code").fill("12345");
  await page.getByRole("button", { name: /Place order/ }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByText("Thanks, your order is in.")).toHaveCount(0);
  expect(await (await page.request.get("/api/orders")).json()).toEqual([]); // nothing was ordered
});

test("the admin edits a price, adds a poster and ships an order", async ({ page, request, browser }) => {
  const { product } = await posterInStock(request, "A4", 1);

  // A customer order for the admin to ship, placed in a separate browser session.
  const shopper = await browser.newContext();
  const shopperPage = await shopper.newPage();
  await signUp(shopperPage);
  await shopperPage.goto(`/p/${product.slug}`);
  await shopperPage.getByRole("button", { name: "Add to cart" }).click();
  await shopperPage.goto("/checkout");
  await fillAddress(shopperPage);
  await shopperPage.getByRole("button", { name: /Place order/ }).click();
  await expect(shopperPage.getByText("Thanks, your order is in.")).toBeVisible();
  const orderNumber = (await shopperPage.getByRole("heading", { level: 1 }).textContent()).replace("Order ", "").trim();
  await shopper.close();

  await signUp(page, "owner@tidewater.test");
  await page.getByRole("link", { name: "Admin" }).click();
  await expect(page.getByText("Revenue · 30 days")).toBeVisible();

  // Inline price edit.
  await page.goto("/admin/products");
  await page.getByLabel(`${product.name} A4 price`).fill("31.50");
  await page.getByRole("row").filter({ has: page.getByLabel(`${product.name} A4 price`) }).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
  const after = (await (await request.get(`/api/products/${product.slug}`)).json()).product;
  expect(after.variants.find((v) => v.size === "A4").priceCents).toBe(3150);

  // New poster, live in the shop straight away.
  const name = `Harbour Fog ${uid()}`;
  await page.getByRole("button", { name: "+ New poster" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Collection").fill("Tides");
  await page.getByRole("button", { name: "Create poster" }).click();
  await expect(page.getByText(name)).toBeVisible();
  await page.goto(`/shop?q=${encodeURIComponent(name)}`);
  await expect(page.getByText(name).first()).toBeVisible();

  // Ship the customer's order.
  await page.goto("/admin/orders");
  const row = page.getByRole("row").filter({ hasText: orderNumber });
  await row.getByRole("button", { name: "Mark shipped" }).click();
  await expect(row.getByRole("button", { name: "Mark shipped" })).toHaveCount(0);
});

test("the demo account can look at the admin but not change it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try a demo account" }).click();
  await expect(page.getByRole("button", { name: "Exit demo" })).toBeVisible();

  await page.goto("/account/orders");
  await expect(page.getByRole("heading", { name: "Your orders" })).toBeVisible();
  await expect(page.getByText(/^TW-/)).toHaveCount(2);

  await page.goto("/admin/products");
  await expect(page.getByRole("button", { name: "+ New poster" })).toBeDisabled();

  await page.getByRole("button", { name: "Exit demo" }).click();
  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
});

test("a slow (sleeping) API shows the waking-up notice until it answers", async ({ page }) => {
  // Hold the product list for 4.5 s, like a free-tier server waking up.
  await page.route("**/api/products*", async (route) => {
    await new Promise((r) => setTimeout(r, 4500));
    await route.continue();
  });
  await page.goto("/shop");
  const notice = page.getByRole("status").filter({ hasText: "Waking up the server" });
  await expect(notice).toBeVisible({ timeout: 4000 });
  await expect(notice).toBeHidden({ timeout: 10000 });
  await expect(page.locator('a[href^="/p/"]').first()).toBeVisible();
});

test("a fast API never shows the notice", async ({ page }) => {
  await page.goto("/shop");
  await expect(page.locator('a[href^="/p/"]').first()).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(page.getByText("Waking up the server")).toHaveCount(0);
});
