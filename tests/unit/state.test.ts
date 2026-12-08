import { describe, it } from "node:test";
import assert from "node:assert";
import { setCookieList } from "../../src/utils.ts";
import miniCookies from "../../src/index.ts";
import miniCookiesWithState from "../../src/state.ts";
import { createDom } from "../fixtures/dom.ts";

const dom = createDom();

describe("cookie values", () => {
  ["%41", "100%", "%2541"].forEach((value) => {
    it(`round-trips ${value} without decoding twice`, () => {
      const cookies = miniCookiesWithState();
      try {
        cookies.set("encoded", value);
        assert.strictEqual(setCookieList().encoded, value);
        assert.strictEqual(cookies.get("encoded"), value);
      } finally {
        cookies.remove("encoded");
      }
    });
  });

  ["YWJj==", "first=second=third", "=leading"].forEach((value) => {
    it(`preserves equals signs in ${value} from external cookies`, () => {
      const cookies = miniCookiesWithState();
      try {
        document.cookie = `token=${value}`;
        assert.strictEqual(setCookieList().token, value);
        assert.strictEqual(cookies.get("token"), value);
      } finally {
        cookies.remove("token");
      }
    });
  });
});

describe("cookie names", () => {
  ["constructor", "toString", "__proto__"].forEach((name) => {
    it(`round-trips a cookie named ${name}`, () => {
      const cookies = miniCookiesWithState({ id: "cookie-name-regression" });
      try {
        cookies.set(name, "cookie-value");
        assert.strictEqual(cookies.get(name), "cookie-value");
        const state = cookies.review();
        assert.ok(state && Object.hasOwn(state, name));
      } finally {
        cookies.remove(name).clearState();
      }
    });
  });
});

describe("instance configuration", () => {
  it("respects changes to the debug flag", (t) => {
    const debug = t.mock.method(console, "debug", () => {});
    const cookies = miniCookiesWithState();
    cookies.isDebugging = true;
    cookies.get("missing");
    cookies.isDebugging = false;
    cookies.get("missing");
    assert.strictEqual(debug.mock.callCount(), 1);
  });
});

describe("state persistence", () => {
  it("persists values and attributes across instances", () => {
    const cookies = miniCookiesWithState({ id: "persistent-state" });
    cookies.set("theme", "dark", { path: "/", days: 7 });
    assert.deepStrictEqual(miniCookiesWithState({ id: "persistent-state" }).review(), {
      theme: { name: "theme", value: "dark", attrs: { path: "/", days: 7 } },
    });
    cookies.clearState();
  });

  it("replaces a cookie's previous value and attributes", () => {
    const cookies = miniCookiesWithState({ id: "replacement-state" });
    cookies.set("theme", "dark", { path: "/" });
    cookies.set("theme", "light");
    assert.deepStrictEqual(cookies.review(), { theme: { name: "theme", value: "light" } });
    cookies.clearState();
  });

  it("isolates state and clearing by instance id", () => {
    const first = miniCookiesWithState({ id: "first-state" });
    const second = miniCookiesWithState({ id: "second-state" });
    first.set("theme", "dark");
    second.set("theme", "light");
    first.clearState();
    assert.deepStrictEqual(first.review(), {});
    assert.deepStrictEqual(second.review(), { theme: { name: "theme", value: "light" } });
    assert.strictEqual(localStorage.getItem("first-state"), null);
    second.clearState();
  });
});

describe("state updates", () => {
  it("removes one cookie with one state write", (t) => {
    const cookies = miniCookiesWithState({ id: "removal-state" });
    cookies.set("first", "one");
    cookies.set("second", "two");
    const storage = t.mock.method(dom.window.Storage.prototype, "setItem");
    const result = cookies.remove("first");
    assert.strictEqual(result, cookies);
    assert.strictEqual(storage.mock.callCount(), 1);
    assert.deepStrictEqual(cookies.review(), { second: { name: "second", value: "two" } });
    cookies.clearState();
  });

  it("supports direct state updates and method chaining", () => {
    const cookies = miniCookiesWithState({ id: "direct-state" });
    const updated = cookies.updateState("external", "tracked", { path: "/" });
    assert.strictEqual(updated, cookies);
    assert.strictEqual(cookies.get("external"), undefined);
    assert.deepStrictEqual(cookies.review(), {
      external: { name: "external", value: "tracked", attrs: { path: "/" } },
    });
    const cleared = cookies.clearState();
    assert.strictEqual(cleared, cookies);
    assert.strictEqual(localStorage.getItem("direct-state"), null);
  });

  it("keeps state disabled on the default entrypoint", () => {
    const cookies = miniCookies();
    cookies.set("disabled", "value");
    const state = miniCookiesWithState({ id: "disabled-state" });
    assert.deepStrictEqual(state.review(), {});
    assert.strictEqual(state.get("disabled"), "value");
    cookies.remove("disabled");
  });
});

describe("state debugging", () => {
  it("keeps debug logging available with state", (t) => {
    const debug = t.mock.method(console, "debug", () => {});
    const info = t.mock.method(console, "info", () => {});
    const cookies = miniCookiesWithState({ id: "debug-state", debug: true });
    cookies.set("debugged", "value");
    cookies.get("debugged");
    cookies.review();
    assert.deepStrictEqual(debug.mock.calls[0].arguments, [
      {
        "mini-cookies": { name: "debugged", value: "value" },
      },
    ]);
    assert.deepStrictEqual(info.mock.calls[0].arguments, [
      {
        "mini-cookies": { debugged: { name: "debugged", value: "value" } },
      },
    ]);
    cookies.remove("debugged").clearState();
  });
});

describe("MiniCookies state", () => {
  it("keeps chaining on the state instance", () => {
    const state = miniCookiesWithState({ id: "chain-state" })
      .set("chained", "value")
      .remove("chained")
      .review();
    assert.deepStrictEqual(state, {});
    miniCookiesWithState({ id: "chain-state" }).clearState();
  });

  it("clears saved metadata without deleting cookies", () => {
    const cookies = miniCookiesWithState({ id: "same-name-cookie" });
    try {
      cookies.set("same-name-cookie", "keep");
      cookies.clearState();
      assert.strictEqual(cookies.get("same-name-cookie"), "keep");
      assert.deepStrictEqual(cookies.review(), {});
      assert.strictEqual(localStorage.getItem("same-name-cookie"), null);
    } finally {
      cookies.remove("same-name-cookie").clearState();
    }
  });

  it("updates state", () => {
    const cookies = miniCookiesWithState();
    cookies.set("biz", "buzz");
    assert.deepStrictEqual(cookies.review(), {
      biz: { name: "biz", value: "buzz" },
    });
    cookies.clearState();
  });

  it("clears state", () => {
    const cookies = miniCookiesWithState();
    cookies.set("flower", "power");
    assert.deepStrictEqual(cookies.review(), {
      flower: { name: "flower", value: "power" },
    });
    cookies.clearState();
    assert.deepStrictEqual(cookies.review(), {});
  });
});
