import { JSDOM } from "jsdom";

export function createDom() {
  const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>", {
    url: "http://localhost",
    storageQuota: 10000000,
  });
  global.document = dom.window.document;
  global.localStorage = dom.window.localStorage;
  return dom;
}
