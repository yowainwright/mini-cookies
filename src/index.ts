import { setCookieAttributes, setCookieList } from "./utils.ts";
import type { CookieAttributes, CookieFactory } from "./types.ts";

const cookieMethods = {
  get(name: string): string | undefined {
    const cookies = setCookieList();
    const hasCookie = Object.hasOwn(cookies, name);
    const value = hasCookie ? cookies[name] : undefined;
    if (value) return value;
  },
  set(this: CookieFactory, name: string, value: string, attrs: CookieAttributes = {}) {
    const cookieValue = encodeURIComponent(value);
    const cookieAttributes = setCookieAttributes(attrs);
    document.cookie = `${name}=${cookieValue};${cookieAttributes}`;
    return this;
  },
  remove(this: CookieFactory, name: string) {
    this.set(name, "", { days: -1 });
    return this;
  },
};

export default function miniCookies(): CookieFactory {
  return { ...cookieMethods };
}
