import { describe, it } from "node:test";
import assert from "node:assert";
import { setCookieAttributes } from "../../src/utils.ts";
import { createDom } from "../fixtures/dom.ts";

const dom = createDom();

describe("attribute values", () => {
  it("serializes explicit attributes without mutating the input", () => {
    const attrs = { path: "/", domain: "localhost", samesite: "lax" as const };
    const result = setCookieAttributes(attrs);
    assert.strictEqual(result, "; path=/; domain=localhost; samesite=lax");
    assert.deepStrictEqual(attrs, { path: "/", domain: "localhost", samesite: "lax" });
  });

  [
    { days: 0, expires: "Tue, 01 Jan 2030 00:00:00 GMT" },
    { days: 1, expires: "Wed, 02 Jan 2030 00:00:00 GMT" },
    { days: -1, expires: "Mon, 31 Dec 2029 00:00:00 GMT" },
    { days: 1.5, expires: "Wed, 02 Jan 2030 12:00:00 GMT" },
  ].forEach(({ days, expires }) => {
    it(`converts ${days} days to an expiration date`, (t) => {
      t.mock.method(Date, "now", () => 1893456000000);
      const result = setCookieAttributes({ days });
      const expiration = new RegExp(`^; expires=${expires};?$`);
      assert.match(result, expiration);
    });
  });

  it("does not expand secure helpers over HTTP", () => {
    const result = setCookieAttributes({ isSecure: true, isStrictSecure: true, path: "/app" });
    assert.strictEqual(result, "; path=/app");
  });
});

describe("attributes", () => {
  it("expires attr prefers days", () => {
    const today = new Date();
    const expires = new Date(today.setDate(today.getDate() + 7));
    const result = setCookieAttributes({ days: 1, expires });
    assert.ok(result.includes("expires="));
  });

  it("serializes an explicit expiration without requiring other attributes", () => {
    const expires = new Date("2030-01-01T00:00:00Z");
    const result = setCookieAttributes({ expires });
    assert.match(result, /; expires=Tue, 01 Jan 2030 00:00:00 GMT/);
  });

  it("expands isSecure without emitting the control flag", () => {
    withDocumentUrl("https://localhost", () => {
      const result = setCookieAttributes({ isSecure: true });
      assert.match(result, /; secure/);
      assert.match(result, /; __Secure-/);
      assert.match(result, /; samesite=strict/);
      assert.doesNotMatch(result, /isSecure/);
    });
  });

  it("expands isStrictSecure without emitting unsafe domain", () => {
    withDocumentUrl("https://localhost", () => {
      const result = setCookieAttributes({
        domain: "example.com",
        isStrictSecure: true,
      });
      assert.match(result, /; secure/);
      assert.match(result, /; __Secure-/);
      assert.match(result, /; __Host-/);
      assert.match(result, /; path=\//);
      assert.match(result, /; samesite=strict/);
      assert.doesNotMatch(result, /domain=/);
      assert.doesNotMatch(result, /isStrictSecure/);
    });
  });
});

describe("combined secure attributes", () => {
  it("combines secure helpers with explicit attributes", () => {
    withDocumentUrl("https://localhost", () => {
      const attrs = { isSecure: true, isStrictSecure: true, path: "/app", domain: "localhost" };
      const result = setCookieAttributes(attrs);
      assert.match(result, /; secure/);
      assert.match(result, /; __Secure-/);
      assert.match(result, /; __Host-/);
      assert.match(result, /; samesite=strict/);
      assert.match(result, /; path=\//);
      assert.doesNotMatch(result, /domain=|\/app|isSecure|isStrictSecure/);
      assert.deepStrictEqual(attrs, {
        isSecure: true,
        isStrictSecure: true,
        path: "/app",
        domain: "localhost",
      });
    });
  });
});

describe("expiration precedence", () => {
  it("prefers days over an explicit expiration with other attributes", (t) => {
    t.mock.method(Date, "now", () => 1893456000000);
    const expires = new Date("2040-01-01T00:00:00Z");
    const result = setCookieAttributes({ expires, days: 1, path: "/" });
    assert.match(result, /; expires=Wed, 02 Jan 2030 00:00:00 GMT/);
    assert.match(result, /; path=\//);
    assert.doesNotMatch(result, /2040/);
  });
});

function withDocumentUrl(url: string, callback: () => void) {
  dom.reconfigure({ url });
  try {
    callback();
  } finally {
    dom.reconfigure({ url: "http://localhost" });
  }
}
