import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/test-bundled.html");
  await page.waitForFunction(() => window.pageReady);
});

test("verifies cookies are actually set in browser", async ({ page }) => {
  await page.context().clearCookies();

  await page.evaluate(() => {
    const cookies = window.miniCookies();
    cookies.set("browserTest", "browserValue");
  });

  const cookies = await page.context().cookies();
  const testCookie = cookies.find((cookie) => cookie.name === "browserTest");

  expect(testCookie).toBeDefined();
  expect(testCookie?.value).toBe("browserValue");
});

test("verifies cookie attributes are set correctly", async ({ page }) => {
  await page.context().clearCookies();

  await page.evaluate(() => {
    const cookies = window.miniCookies();
    cookies.set("attrTest", "attrValue", {
      path: "/",
      days: 1,
    });
  });

  const cookies = await page.context().cookies();
  const testCookie = cookies.find((cookie) => cookie.name === "attrTest");

  expect(testCookie).toBeDefined();
  expect(testCookie?.path).toBe("/");
  expect(testCookie?.expires).toBeGreaterThan(Date.now() / 1000);
});

test("verifies cookie removal works", async ({ page }) => {
  await page.context().clearCookies();

  await page.evaluate(() => {
    const cookies = window.miniCookies();
    cookies.set("removeTest", "removeValue");
    cookies.remove("removeTest");
  });

  const cookies = await page.context().cookies();
  const testCookie = cookies.find((cookie) => cookie.name === "removeTest");

  if (testCookie) {
    expect(testCookie.expires).toBeLessThan(Date.now() / 1000);
  }
});

test("verifies localStorage state persistence", async ({ page }) => {
  await page.context().clearCookies();

  await page.evaluate(() => {
    const cookies = window.miniCookiesState({ id: "test-state" });
    cookies.set("stateTest", "stateValue");
  });

  const localStorageState = await page.evaluate(() => localStorage.getItem("test-state"));

  expect(localStorageState).toBeTruthy();
  const parsedState = JSON.parse(localStorageState);
  expect(parsedState).toEqual({
    stateTest: {
      name: "stateTest",
      value: "stateValue",
    },
  });
});

test("verifies state clears properly", async ({ page }) => {
  await page.context().clearCookies();

  await page.evaluate(() => {
    const cookies = window.miniCookiesState({ id: "clearTest" });
    cookies.set("clearTest", "clearValue");
    cookies.clearState();
  });

  const localStorageState = await page.evaluate(() => localStorage.getItem("clearTest"));

  expect(localStorageState).toBeNull();
  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "clearTest")?.value).toBe("clearValue");
});

test("verifies URL encoding/decoding works", async ({ page }) => {
  await page.context().clearCookies();

  const specialValue = "hello world & special chars!";

  await page.evaluate((value) => {
    const cookies = window.miniCookies();
    cookies.set("encodingTest", value);
  }, specialValue);

  const retrievedValue = await page.evaluate(() => {
    const cookies = window.miniCookies();
    return cookies.get("encodingTest");
  });

  expect(retrievedValue).toBe(specialValue);

  const cookies = await page.context().cookies();
  const testCookie = cookies.find((cookie) => cookie.name === "encodingTest");
  expect(testCookie?.value).toBe(encodeURIComponent(specialValue));
});

(["miniCookies", "miniCookiesState"] as const).forEach((factoryName) => {
  test(`preserves percent signs and equals signs with ${factoryName}`, async ({ page }) => {
    const result = await page.evaluate((name) => {
      const cookies = window[name]();
      cookies.set("encodedLiteral", "%41");
      cookies.set("percentage", "100%");
      document.cookie = "externalValue=one=two==";
      const encoded = cookies.get("encodedLiteral");
      const percentage = cookies.get("percentage");
      const external = cookies.get("externalValue");
      return { encoded, percentage, external };
    }, factoryName);
    expect(result).toEqual({ encoded: "%41", percentage: "100%", external: "one=two==" });
  });
});

test("honors an explicit expiration without other attributes", async ({ page }) => {
  await page.evaluate(() => {
    const cookies = window.miniCookies();
    const expires = new Date(Date.now() + 864e5);
    cookies.set("explicitExpiration", "saved", { expires });
  });
  const cookies = await page.context().cookies();
  const cookie = cookies.find((item) => item.name === "explicitExpiration");
  expect(cookie?.expires).toBeGreaterThan(Date.now() / 1000);
});

test("verifies debug mode produces console output", async ({ page }) => {
  await page.context().clearCookies();

  const debugMessage = page.waitForEvent("console", {
    predicate: (message) => message.type() === "debug",
  });

  await page.evaluate(() => {
    const cookies = window.miniCookiesState({ debug: true });
    cookies.set("debugTest", "debugValue");
    cookies.get("debugTest");
  });

  const message = await debugMessage;
  const [argument] = message.args();
  const payload = await argument.jsonValue();
  expect(payload).toEqual({ "mini-cookies": { name: "debugTest", value: "debugValue" } });
});
