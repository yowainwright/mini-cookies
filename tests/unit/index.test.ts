import { describe, it } from "node:test";
import assert from "node:assert";
import { setCookieList } from "../../src/utils.ts";
import miniCookies from "../../src/index.ts";
import { createDom } from "../fixtures/dom.ts";

createDom();

describe("MiniCookies", () => {
  it("exposes the core cookie API", () => {
    const methods = Object.keys(miniCookies()).sort();
    assert.deepStrictEqual(methods, ["get", "remove", "set"]);
  });

  it("miniCookies is defined", () => {
    assert.ok(typeof miniCookies === "function");
  });

  it("gets cookies", () => {
    document.cookie = "foo=bar;";
    assert.strictEqual(miniCookies().get("foo"), "bar");
  });

  it("sets cookies", () => {
    assert.strictEqual(miniCookies().set("biz", "baz").get("biz"), "baz");
  });

  it("removes a cookie", () => {
    assert.strictEqual(miniCookies().set("fiz", "buz").get("fiz"), "buz");
    assert.strictEqual(miniCookies().remove("fiz").get("fiz"), undefined);
  });
});

describe("cookie values", () => {
  ["%41", "100%", "%2541"].forEach((value) => {
    it(`round-trips ${value} without decoding twice`, () => {
      const cookies = miniCookies();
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
      const cookies = miniCookies();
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
    it(`does not return an inherited ${name} property for a missing cookie`, () => {
      const cookies = miniCookies();
      cookies.remove(name);
      assert.strictEqual(cookies.get(name), undefined);
    });
  });
});
