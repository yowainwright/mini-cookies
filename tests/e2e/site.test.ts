import { expect, test } from "@playwright/test";

const siteUrl = "http://127.0.0.1:4174/mini-cookies/";

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\//, async (route) => {
    await route.abort();
  });
});

test("renders the README as site documentation", async ({ page }) => {
  let pageError: Error | undefined;
  page.on("pageerror", (error) => {
    pageError = error;
  });
  await page.goto(siteUrl);
  const docs = page.locator(".mc__container--docs");
  await expect(docs.getByRole("heading", { name: "Entrypoints", exact: true })).toBeVisible();
  await expect(docs).toContainText("mini-cookies/state");
  expect(pageError).toBeUndefined();
});

test("adds, restores, and removes a cookie through the site demo", async ({ page }) => {
  await page.goto(siteUrl);
  await page.getByPlaceholder("Input a cookie name!").fill("theme");
  await page.getByPlaceholder("Input the cookie's value!").fill("dark");
  await page.getByRole("button", { name: "Add a cookie!" }).click();
  const card = page.locator(".mc__figure").filter({ hasText: "theme" });
  await expect(card).toContainText("dark");
  const saved = await page.context().cookies();
  expect(saved).toEqual(
    expect.arrayContaining([expect.objectContaining({ name: "theme", value: "dark" })]),
  );
  await page.reload();
  await expect(card).toContainText("dark");
  await page.getByRole("button", { name: "Remove theme" }).click();
  await expect(card).toHaveCount(0);
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => cookie.name === "theme")).toBe(false);
});

test("rejects whitespace-only cookie names", async ({ page }) => {
  await page.goto(siteUrl);
  await page.getByLabel("Cookie name", { exact: true }).fill("   ");
  await page.getByLabel("Cookie value", { exact: true }).fill("dark");
  await expect(page.getByRole("button", { name: "Add a cookie!" })).toBeDisabled();
});

test("trims cookie names and preserves whitespace in values", async ({ page }) => {
  await page.goto(siteUrl);
  await page.getByLabel("Cookie name", { exact: true }).fill("  theme  ");
  await page.getByLabel("Cookie value", { exact: true }).fill(" dark ");
  await page.getByRole("button", { name: "Add a cookie!" }).click();
  const state = await page.evaluate(() => {
    const saved = localStorage.getItem("mini-cookies-demo") ?? "{}";
    return JSON.parse(saved);
  });
  expect(state.theme).toEqual({ name: "theme", value: " dark " });
  const cookies = await page.context().cookies();
  expect(cookies).toEqual(
    expect.arrayContaining([expect.objectContaining({ name: "theme", value: "%20dark%20" })]),
  );
});

test("keeps README images inside a mobile viewport", async ({ page }) => {
  const wideImage = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="200"></svg>';
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("https://user-images.githubusercontent.com/**", async (route) => {
    await route.fulfill({ contentType: "image/svg+xml", body: wideImage });
  });
  await page.goto(siteUrl);
  const image = page.getByAltText("mini-cookies", { exact: true });
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(1600);
  const hasOverflow = await page.evaluate(() => {
    const overflowsViewport = document.documentElement.scrollWidth > window.innerWidth;
    return overflowsViewport;
  });
  expect(hasOverflow).toBe(false);
});
