import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { runInContext } from "node:vm";
import { JSDOM } from "jsdom";

const projectPath = fileURLToPath(new URL("../../", import.meta.url));
const runFile = promisify(execFile);
const jsdomPath = createRequire(import.meta.url).resolve("jsdom");

it("installs and exercises the packed package", async (t) => {
  const directory = fixture(t);
  const tarball = await pack(directory);
  const consumer = await install(directory, tarball);
  const manifest = readManifest(consumer);
  assert.strictEqual(manifest.name, "mini-cookies");
  const expected = JSON.parse(readFileSync(join(projectPath, "package.json"), "utf8"));
  assert.strictEqual(manifest.version, expected.version);
  await checkConsumers(consumer);
  checkBrowserBundles(consumer);
});

function fixture(t: TestContext) {
  const parent = join(projectPath, "node_modules/.cache");
  mkdirSync(parent, { recursive: true });
  const directory = mkdtempSync(join(parent, "mini-cookies-package-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

async function pack(directory: string) {
  const supplied = process.env.MINI_COOKIES_TARBALL;
  if (supplied) return resolve(supplied);
  const args = ["pack", "--ignore-scripts", "--json", "--pack-destination", directory];
  const { stdout } = await run("npm", args, projectPath, directory);
  const [packed] = Object.values(JSON.parse(stdout)) as { filename: string }[];
  return join(directory, packed.filename);
}

async function install(directory: string, tarball: string) {
  const consumer = join(directory, "consumer");
  mkdirSync(consumer);
  const manifest = { name: "mini-cookies-package-consumer", private: true, type: "module" };
  writeFileSync(join(consumer, "package.json"), JSON.stringify(manifest));
  const args = [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--no-package-lock",
    tarball,
  ];
  await run("npm", args, consumer, directory);
  return consumer;
}

function readManifest(consumer: string) {
  const path = join(consumer, "node_modules/mini-cookies/package.json");
  return JSON.parse(readFileSync(path, "utf8"));
}

async function checkConsumers(consumer: string) {
  const path = join(consumer, "smoke.mjs");
  writeFileSync(path, consumerSource());
  await run(process.execPath, [path], consumer);
  await run(process.execPath, ["--conditions=development", path], consumer);
  await checkTypes(consumer, "development");
  await checkTypes(consumer, "production");
}

function consumerSource() {
  return `
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { JSDOM } from ${JSON.stringify(jsdomPath)};
import main from "mini-cookies";
import core from "mini-cookies/core";
import state from "mini-cookies/state";
const require = createRequire(import.meta.url);
const dom = new JSDOM("", { url: "https://example.com/" });
globalThis.document = dom.window.document;
globalThis.localStorage = dom.window.localStorage;
const cookies = core();
assert.deepEqual(Object.keys(cookies).sort(), ["get", "remove", "set"]);
assert.equal(cookies.set("roundtrip", "100%=%41").get("roundtrip"), "100%=%41");
assert.equal(cookies.remove("roundtrip").get("roundtrip"), undefined);
const tracked = state({ id: "packed-smoke" });
tracked.set("theme", "dark");
assert.deepEqual(tracked.review(), { theme: { name: "theme", value: "dark" } });
tracked.clearState();
assert.equal(tracked.get("theme"), "dark");
assert.deepEqual(tracked.review(), {});
for (const specifier of ["mini-cookies", "mini-cookies/core", "mini-cookies/state"]) {
  assert.equal(typeof require(specifier).default, "function");
}
const development = process.execArgv.includes("--conditions=development");
assert.equal(typeof main().review === "function", development);
`;
}

async function checkTypes(consumer: string, mode: "development" | "production") {
  const fixturePath = join(projectPath, `tests/fixtures/main-${mode}.ts`);
  const target = join(consumer, `main-${mode}.ts`);
  writeFileSync(target, readFileSync(fixturePath, "utf8"));
  const compiler = join(projectPath, "node_modules/.bin/tsc");
  const args = [
    "--ignoreConfig",
    "--noEmit",
    "--strict",
    "--target",
    "esnext",
    "--module",
    "nodenext",
    "--moduleResolution",
    "nodenext",
    "--customConditions",
    mode,
    target,
  ];
  await run(compiler, args, consumer);
}

function run(command: string, args: string[], cwd: string, directory = cwd) {
  const cache = join(directory, "npm-cache");
  const env = { ...process.env, NODE_OPTIONS: "", npm_config_cache: cache };
  return runFile(command, args, { cwd, env, timeout: 120000 });
}

function checkBrowserBundles(consumer: string) {
  const dom = new JSDOM("", { url: "https://example.com/", runScripts: "outside-only" });
  const context = dom.getInternalVMContext();
  const directory = join(consumer, "node_modules/mini-cookies/dist");
  ["mini-cookies.umd.js", "state.umd.js"].forEach((name) => {
    const source = readFileSync(join(directory, name), "utf8");
    runInContext(source, context);
  });
  const core = dom.window.miniCookies();
  core.set("browser", "packed");
  assert.strictEqual(core.get("browser"), "packed");
  const state = dom.window.miniCookiesState();
  state.set("tracked", "value");
  assert.strictEqual(state.review().tracked.value, "value");
  dom.window.close();
}
