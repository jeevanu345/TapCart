import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("TapCartDemo123!");
  await page.getByRole("button", { name: "Sign in to your workspace" }).click();
  await expect(page).toHaveURL(
    email.startsWith("admin@")
      ? /\/admin$/
      : email.startsWith("store@")
        ? /\/store\/overview$/
        : /\/customer$/,
  );
}

test("store operations render live data, create stock, answer a question, and fit mobile", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page, "store@tapcart.local");
  await expect(page).toHaveURL(/store\/overview/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.screenshot({ path: "test-results/tapcart-overview-desktop.png", fullPage: true });
  await page.getByRole("link", { name: "Inventory", exact: true }).click();
  await page.getByRole("button", { name: "Add product", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Product name").fill("E2E Ceramic Cup");
  await dialog.getByLabel("SKU", { exact: true }).fill("E2E-CUP");
  await dialog.getByLabel("Category", { exact: true }).fill("Home & living");
  await dialog.getByLabel("Price (₹)").fill("149.50");
  await dialog.getByLabel("Initial physical units").fill("2");
  await dialog.getByRole("button", { name: "Add product", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText("E2E Ceramic Cup", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: /Intelligence/ }).click();
  await page.getByRole("button", { name: "Assistant", exact: true }).click();
  await page.getByLabel("Your question").fill("Which products need restocking?");
  await page.getByRole("button", { name: "Ask store assistant" }).click();
  await expect(page.locator(".lab-answer").first()).toContainText(/available|reorder|observed/i);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Inventory", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  for (const selector of [
    ".panel",
    ".metric-strip>div",
    ".button.primary",
    ".select-trigger",
    ".product-art",
  ]) {
    await expect(page.locator(selector).first()).toHaveCSS("border-top-left-radius", "0px");
  }
  await expect(page.getByRole("button", { name: "Search workspace" })).toBeVisible();
  await expect(page.locator(".inventory-table .row-actions").first()).toBeInViewport();
  await page.screenshot({ path: "test-results/tapcart-inventory-mobile.png", fullPage: true });
  expect(errors).toEqual([]);
});

test("shopper reserves an exact unit, checks out at desk, and staff settles it", async ({
  browser,
}) => {
  const shopper = await browser.newContext();
  const store = await browser.newContext();
  const page = await shopper.newPage();
  await signIn(page, "shopper@tapcart.local");
  await expect(page).toHaveURL(/customer/);
  const units = await page.request.get("/api/units");
  const rows: { id: string; status: string; name: string }[] = await units.json();
  const unit = rows.find((row) => row.status === "AVAILABLE");
  if (!unit) throw new Error("Seed must include an available physical unit.");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`/u/${unit.id}`);
  await page.getByRole("button", { name: /Reserve this item/ }).click();
  await expect(page).toHaveURL(/customer/);
  await expect(page.getByText(unit.name, { exact: true }).last()).toBeVisible();
  await expect(page.locator("#basket")).toBeInViewport();
  await page.keyboard.press("Home");
  await page.getByRole("link", { name: "View basket" }).click();
  await expect(page.locator("#basket")).toBeInViewport();
  await page.getByRole("button", { name: /checkout|check out/i }).click();
  const keys: string[] = [];
  await page.route("**/api/orders", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length > 1) return route.continue();
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await route.abort("failed");
  });
  const place = page.getByRole("dialog").getByRole("button", { name: "Place order" });
  await place.click();
  await expect(page.getByRole("dialog")).toContainText(/failed to fetch|response was lost/i);
  await place.click();
  await expect.poll(() => keys.length).toBe(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  await expect(page.getByText("payment pending", { exact: true }).first()).toBeVisible();
  await expect(page.locator(".shopper-order-list .status").first()).toBeVisible();
  await page.reload();
  const basket = page.locator("#basket");
  await expect(basket.getByRole("button", { name: "Resume order" })).toBeVisible();
  await expect(basket.getByRole("button", { name: "Ready to checkout" })).toHaveCount(0);
  await basket.getByRole("button", { name: "Resume order" }).click();
  await expect(page.getByRole("dialog")).toContainText("payment pending");
  await page.keyboard.press("Escape");
  const orders = await page.request.get("/api/orders");
  const orderRows: { id: string; status: string }[] = await orders.json();
  const order = orderRows.find((row) => row.status === "PAYMENT_PENDING");
  if (!order) throw new Error("Checkout must persist an order before cash settlement.");
  const staff = await store.newPage();
  await signIn(staff, "store@tapcart.local");
  let unavailable = false;
  await staff.route("**/api/orders", async (route) => {
    if (unavailable) return route.fulfill({ status: 503, json: { error: "Refresh failed" } });
    const response = await route.fetch();
    const rows = await response.json();
    const active = rows.find((row: { id: string }) => row.id === order.id);
    await route.fulfill({
      response,
      json: [
        active,
        { ...active, id: crypto.randomUUID(), paymentMethod: "CARD", customerName: "Card shopper" },
        {
          ...active,
          id: crypto.randomUUID(),
          checkoutProtectedUntil: null,
          customerName: "Expired shopper",
        },
      ],
    });
  });
  await staff.goto("/store/desk");
  await expect(staff.getByText("1 waiting", { exact: true })).toBeVisible();
  await expect(staff.getByText(/Collect by/)).toBeVisible();
  await expect(staff.getByText(/Card shopper|Expired shopper/)).toHaveCount(0);
  unavailable = true;
  await expect(staff.getByText("Refresh failed")).toBeVisible();
  await expect(staff.getByRole("button", { name: "Payment received" })).toHaveCount(0);
  await staff.unroute("**/api/orders");
  await staff.goto(`/store/orders?order=${order.id}`);
  await staff.getByRole("button", { name: "Confirm payment received" }).click();
  await expect(staff.getByRole("dialog").getByText("completed", { exact: true })).toBeVisible();
  await page.goto(`/receipt/${order.id}`);
  await expect(page.getByText(unit.name, { exact: true })).toBeVisible();
  await expect(page.getByText("completed", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: "test-results/tapcart-receipt.png", fullPage: true });
  await shopper.close();
  await store.close();
});

test("administrator approves a second store and the shopper checks out one store at a time", async ({
  page,
  browser,
}) => {
  await signIn(page, "admin@tapcart.local");
  await expect(page).toHaveURL(/admin/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const approve = page.getByRole("button", { name: "Approve store", exact: true }).first();
  await expect(approve).toBeVisible();
  const approval = page.waitForResponse((r) => r.url().endsWith("/approval"));
  await approve.click();
  await expect(page.getByRole("status")).toContainText(/approved/);
  const store = await (await approval).json();
  const { csrfToken } = await (await page.request.get("/api/auth/session")).json();
  async function post(path: string, data: object) {
    const r = await page.request.post("/api/" + path, {
      headers: {
        Origin: new URL(page.url()).origin,
        "X-CSRF-Token": csrfToken,
        "Idempotency-Key": crypto.randomUUID(),
      },
      data,
    });
    expect(r.ok()).toBeTruthy();
    return r.json();
  }
  const product = await post("products", {
    name: "Orchard pears",
    sku: "PEAR",
    priceCents: 29500,
    storeId: store.id,
  });
  const { units } = await post("units", { productId: product.id, quantity: 1 });
  const shopper = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await signIn(shopper, "shopper@tapcart.local");
  const rows = await (await shopper.request.get("/api/units")).json();
  const first = rows.find(
    (u: { storeId: string; status: string }) => u.storeId !== store.id && u.status === "AVAILABLE",
  );
  for (const { id } of [first, units[0]]) {
    await shopper.goto("/u/" + id);
    await shopper.getByRole("button", { name: /Reserve this item/ }).click();
    await expect(shopper).toHaveURL(/customer/);
  }
  const basket = shopper.locator("#basket");
  await expect(basket.getByRole("button", { name: "Ready to checkout" })).toHaveCount(2);
  await basket
    .getByRole("region", { name: store.name })
    .getByRole("button", { name: "Ready to checkout" })
    .click();
  const modal = shopper.getByRole("dialog");
  await expect(modal).toContainText("Orchard pears");
  await expect(modal).not.toContainText(first.name);
  await modal.getByText("Development simulator").click();
  const request = shopper.waitForRequest(
    (r) => r.url().endsWith("/api/orders") && r.method() === "POST",
  );
  await modal.getByRole("button", { name: "Place order" }).click();
  expect((await request).postDataJSON()).toMatchObject({
    expectedTotalCents: 29500,
    items: [{ unitId: units[0].id, expectedPriceCents: 29500 }],
  });
  await modal.getByRole("button", { name: "Simulate failure" }).click();
  await expect(modal).toContainText("payment failed");
  await shopper.keyboard.press("Escape");
  await expect(basket.getByRole("button", { name: "Ready to checkout" })).toHaveCount(1);
  await expect(basket).toContainText(first.name);
  await expect(basket.getByRole("button", { name: "Resume order" })).toHaveCount(0);
  await shopper.close();
});

test("customer registration and local accessibility checks", async ({ page }) => {
  await page.goto("/register");
  await page.getByRole("button", { name: "I’m a shopper" }).click();
  await page.getByLabel("Your name").fill("New Shopper");
  await page.getByLabel("Email address").fill("new-shopper@tapcart.local");
  await page.getByLabel("Password", { exact: true }).fill("ANewShopperPass123!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/customer/);
  const shopper = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(shopper.violations).toEqual([]);
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "store@tapcart.local");
  const store = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(store.violations).toEqual([]);
});

test("landing demo explains a hold, completes locally and leads into registration", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tap the tag");
  for (const selector of [".garment", ".tag-card", ".lp-account .button", ".lp-pricing article"]) {
    await expect(page.locator(selector).first()).toHaveCSS("border-top-left-radius", "0px");
  }
  await expect(page.locator(".hotspot")).toHaveCSS("border-top-left-radius", "50%");
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") writes.push(r.url());
  });
  await page.getByRole("button", { name: "Try the demo" }).click();
  const demo = page.getByRole("dialog");
  await expect(demo).toHaveCSS("border-top-left-radius", "0px");
  await expect(demo).toContainText("available");
  await demo.getByRole("button", { name: "Reserve item" }).click();
  await expect(demo).toContainText("reserved");
  await demo.getByRole("button", { name: "Simulate payment" }).click();
  await expect(demo).toContainText("sold");
  await page.keyboard.press("Escape");
  await expect(demo).toBeHidden();
  expect(writes).toEqual([]);
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(scan.violations).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const toggle = page.getByRole("button", { name: "Open menu" });
  await toggle.click();
  await expect(page.getByRole("button", { name: "Product", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.getByRole("link", { name: "Pricing", exact: true }).first().click();
  await expect(page).toHaveURL(/#pricing/);
  await page.getByRole("link", { name: "Get started free" }).first().click();
  await expect(page).toHaveURL(/register/);
  expect(errors).toEqual([]);
});

test("workspace: palette, theme, reports, desk, labels and a teammate invitation", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await signIn(page, "store@tapcart.local");
  await expect(page.locator(".metric-strip")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox").fill("reports");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/store\/reports/);
  await page.getByRole("button", { name: "7d" }).click();
  await expect(page.getByText("Last 7 days, net of returns")).toBeVisible();
  await page.getByRole("button", { name: "Switch to black theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".metric-strip")).toBeVisible();
  await page.waitForTimeout(800);
  const dark = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(dark.violations).toEqual([]);
  await page.getByRole("button", { name: "Switch to white theme" }).click();
  await page.getByRole("link", { name: "Desk", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Desk" })).toBeVisible();
  await page.getByRole("link", { name: "Tag studio" }).click();
  await page.getByRole("checkbox", { name: "Select all visible units" }).check();
  await page.getByRole("button", { name: "Print QR labels" }).click();
  await expect(page).toHaveURL(/labels/);
  await expect(page.getByRole("img", { name: /QR code for/ }).first()).toBeVisible();
  await page.goto("/store/settings?tab=team");
  await page.getByRole("button", { name: "Invite teammate" }).click();
  await page.getByRole("button", { name: "Create invitation link" }).click();
  const link = await page.getByLabel("Invitation link").inputValue();
  const teammate = await browser.newContext();
  const invited = await teammate.newPage();
  await invited.goto(link);
  await invited.getByLabel("Your name").fill("Riya Staff");
  await invited.getByLabel("Email address").fill("riya@tapcart.local");
  await invited.getByLabel("Password", { exact: true }).fill("ARiyaStaffPass123!");
  await invited.getByRole("button", { name: "Join store" }).click();
  await expect(invited).toHaveURL(/store\/overview/);
  await invited.goto("/store/settings?tab=store");
  await expect(invited.getByText("Only managers can change these.")).toBeVisible();
  await invited.goto(link);
  await expect(invited).toHaveURL(/store\/overview/);
  await teammate.close();
  expect(errors).toEqual([]);
  await context.close();
});

test("store identity follows a saved rename", async ({ page }) => {
  await signIn(page, "store@tapcart.local");
  await page.goto("/store/settings");
  const name = page.getByLabel("Store name", { exact: true });
  const original = await name.inputValue();
  const save = page.getByRole("button", { name: "Save changes" });
  const title = page.locator(".crumb");
  await name.fill("Corner Store");
  await save.click();
  await expect(title).toContainText("Corner Store");
  await name.fill(original);
  await save.click();
  await expect(title).toContainText(original);
});
