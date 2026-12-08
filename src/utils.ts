import type { CookieAttributes, CookieDictionary } from "./types.ts";

const flagAttributes = ["secure", "__Secure-", "__Host-"];

export function setCookieAttributes(attrs: CookieAttributes = {}): string {
  const smartAttributes = getSmartAttributes(attrs);
  const entries = Object.entries(smartAttributes);
  return entries.map(getCookieAttribute).join("");
}

export function setCookieList(): CookieDictionary {
  const entries = document.cookie.split(";").map((cookie) => {
    const [key, ...parts] = cookie.split("=");
    const name = key.trim();
    const value = decodeURIComponent(parts.join("="));
    return [name, value];
  });
  return Object.fromEntries(entries);
}

function getSmartAttributes(attributes: CookieAttributes): CookieAttributes {
  const { days, isSecure, isStrictSecure, ...attrs } = attributes;
  const isSecureProtocol = document.location.protocol === "https:";
  const hasSecureHelper = (isSecure || isStrictSecure) && isSecureProtocol;
  const hasStrictHelper = isStrictSecure && isSecureProtocol;
  if (hasSecureHelper) {
    attrs.secure = true;
    attrs["__Secure-"] = true;
    attrs.samesite = "strict";
  }
  if (hasStrictHelper) {
    delete attrs.domain;
    attrs.path = "/";
    attrs["__Host-"] = "";
  }
  if (days !== undefined) attrs.expires = new Date(Date.now() + days * 864e5);
  return attrs;
}

function getCookieAttribute([attr, value]: [string, unknown]) {
  const isFlagAttr = flagAttributes.includes(attr);
  if (isFlagAttr) return `; ${attr}`;
  const attributeValue = value instanceof Date ? value.toUTCString() : value;
  return `; ${attr}=${attributeValue}`;
}
