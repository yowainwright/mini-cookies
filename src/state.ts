import miniCookies from "./index.ts";
import type { CookieAttributes, CookieState, Options, StateCookieFactory } from "./types.ts";

const coreCookies = miniCookies();

const stateMethods = {
  get(this: StateCookieFactory, name: string) {
    const value = coreCookies.get(name);
    log(this.isDebugging, { name, value }, "debug");
    return value;
  },
  set(this: StateCookieFactory, name: string, value: string, attrs: CookieAttributes = {}) {
    coreCookies.set(name, value, attrs);
    this.updateState(name, value, attrs);
    return this;
  },
  remove(this: StateCookieFactory, name: string) {
    coreCookies.remove(name);
    this.updateState(name, "");
    return this;
  },
  updateState(this: StateCookieFactory, name: string, value: string, attrs: CookieAttributes = {}) {
    const id = this.id;
    const currentState = readState(id);
    const isEmptyRemoval = !value && !Object.keys(currentState).length;
    if (isEmptyRemoval) return this;
    const attributes = Object.keys(attrs).length ? attrs : undefined;
    const updatedCookie = value ? { name, value, attrs: attributes } : undefined;
    const updatedState = { ...currentState, [name]: updatedCookie };
    localStorage.setItem(id, JSON.stringify(updatedState));
    return this;
  },
  clearState(this: StateCookieFactory) {
    localStorage.removeItem(this.id);
    return this;
  },
  review(this: StateCookieFactory) {
    const currentState = readState(this.id);
    log(this.isDebugging, currentState);
    return currentState;
  },
};

export default function miniCookiesWithState({
  debug = false,
  id = "mini-cookies-state",
}: Options = {}): StateCookieFactory {
  return { id, isDebugging: debug, ...stateMethods };
}

function log(isDebugging: boolean, value: unknown, level: "info" | "debug" = "info") {
  if (isDebugging) console[level]({ ["mini-cookies"]: value });
}

function readState(id: string): CookieState {
  const currentStorage = localStorage.getItem(id) || "{}";
  return JSON.parse(currentStorage);
}
