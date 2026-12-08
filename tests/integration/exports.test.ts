import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { rolldown, type Plugin } from "rolldown";

type Mode = "default" | "development" | "production";
type Format = "import" | "require";

const projectUrl = new URL("../../", import.meta.url);
const projectPath = fileURLToPath(projectUrl);
const consumerPath = fileURLToPath(new URL("conditional-consumer.mjs", projectUrl));
const statePath = fileURLToPath(new URL("dist/state.js", projectUrl));
const runFile = promisify(execFile);
const cases: { specifier: string; mode: Mode; state: boolean }[] = [
  { specifier: "mini-cookies", mode: "default", state: false },
  { specifier: "mini-cookies", mode: "development", state: true },
  { specifier: "mini-cookies", mode: "production", state: false },
  { specifier: "mini-cookies/core", mode: "default", state: false },
  { specifier: "mini-cookies/core", mode: "development", state: false },
  { specifier: "mini-cookies/core", mode: "production", state: false },
  { specifier: "mini-cookies/state", mode: "default", state: true },
  { specifier: "mini-cookies/state", mode: "development", state: true },
  { specifier: "mini-cookies/state", mode: "production", state: true },
];
const packageCases = cases.flatMap((testCase) => [
  { ...testCase, format: "import" as const },
  { ...testCase, format: "require" as const },
]);
const declarationCases = [
  { mode: "development", module: "esnext", resolution: "bundler" },
  { mode: "production", module: "esnext", resolution: "bundler" },
  { mode: "development", module: "nodenext", resolution: "nodenext" },
  { mode: "production", module: "nodenext", resolution: "nodenext" },
];

describe("package export conditions", () => {
  packageCases.forEach(({ specifier, format, mode, state }) => {
    it(`${format} ${specifier} selects the expected API in ${mode}`, async () => {
      const result = await inspectFactory(specifier, format, mode);
      assert.deepStrictEqual(result, { common: true, state });
    });
  });
});

describe("browser package resolution", () => {
  it("includes state when the development condition is enabled", async () => {
    const modules = await browserGraph("development");
    assert.ok(modules.has(statePath));
  });

  it("excludes the state module from production bundles", async () => {
    const modules = await browserGraph("production");
    assert.strictEqual(modules.has(statePath), false);
  });
});

describe("conditional declaration exports", () => {
  declarationCases.forEach(({ mode, module: moduleFormat, resolution }) => {
    it(`typechecks the ${mode} main API with ${resolution} resolution`, async () => {
      const compiler = fileURLToPath(new URL("node_modules/.bin/tsc", projectUrl));
      const fixture = fileURLToPath(new URL(`tests/fixtures/main-${mode}.ts`, projectUrl));
      const args = [
        "--ignoreConfig",
        "--noEmit",
        "--strict",
        "--target",
        "esnext",
        "--module",
        moduleFormat,
        "--moduleResolution",
        resolution,
        "--customConditions",
        mode,
        fixture,
      ];
      await runFile(compiler, args, { cwd: projectPath });
    });
  });
});

async function inspectFactory(specifier: string, format: Format, mode: Mode) {
  const script = consumerSource(specifier, format);
  const conditions = mode === "default" ? [] : [`--conditions=${mode}`];
  const args = [...conditions, "--input-type=module", "-e", script];
  const env = { ...process.env, NODE_OPTIONS: "" };
  const { stdout } = await runFile(process.execPath, args, { cwd: projectPath, env });
  return JSON.parse(stdout);
}

function consumerSource(specifier: string, format: Format) {
  const loader = factoryLoader(specifier, format);
  return [
    'import { createRequire } from "node:module";',
    "const require = createRequire(import.meta.url);",
    loader,
    "const cookies = createCookies();",
    'const common = ["get", "set", "remove"].every(name => typeof cookies[name] === "function");',
    'const state = typeof cookies.review === "function";',
    "process.stdout.write(JSON.stringify({ common, state }));",
  ].join("\n");
}

function factoryLoader(specifier: string, format: Format) {
  const name = JSON.stringify(specifier);
  if (format === "require") return `const { default: createCookies } = require(${name});`;
  return `const { default: createCookies } = await import(${name});`;
}

async function browserGraph(mode: Mode) {
  const modules = new Set<string>();
  const plugin = consumerPlugin(modules);
  const conditionNames = [mode, "browser", "import", "default"];
  const resolve = { conditionNames };
  const bundle = await rolldown({
    input: consumerPath,
    platform: "browser",
    resolve,
    plugins: [plugin],
  });
  try {
    await bundle.generate({ format: "esm", minify: true, sourcemap: false });
    return modules;
  } finally {
    await bundle.close();
  }
}

function consumerPlugin(modules: Set<string>): Plugin {
  return {
    name: "conditional-exports-consumer",
    resolveId(id) {
      if (id === consumerPath) return id;
    },
    load(id) {
      if (id === consumerPath) return 'export { default } from "mini-cookies";';
    },
    moduleParsed(module) {
      modules.add(module.id);
    },
  };
}
