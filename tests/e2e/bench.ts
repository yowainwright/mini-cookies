import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { rolldown, type InputOptions, type Plugin } from "rolldown";

type Target = { name: string; input: string };
type Result = { name: string; raw: number; gzip: number; brotli: number };

const rootUrl = new URL("../../", import.meta.url);
const coreName = "mini-cookies";
const referenceName = "js-cookie@3.0.8";
const stateName = "mini-cookies/state";

const targets: Target[] = [
  { name: coreName, input: "src/index.ts" },
  { name: stateName, input: "src/state.ts" },
  {
    name: referenceName,
    input: "https://cdn.jsdelivr.net/npm/js-cookie@3.0.8/dist/js.cookie.mjs",
  },
];

async function main() {
  const outcomes = await Promise.allSettled(targets.map(measureTarget));
  const results = outcomes.map((outcome) => {
    if (outcome.status === "rejected") throw outcome.reason;
    return outcome.value;
  });
  process.stdout.write(
    "Identical Rolldown settings: minified ESM, no sourcemaps; sizes in bytes.\n\n",
  );
  process.stdout.write("| target | raw | gzip | brotli |\n| --- | ---: | ---: | ---: |\n");
  results.forEach(writeRow);
  checkCoreSize(results);
}

function checkCoreSize(results: Result[]) {
  const byName = new Map(results.map((result) => [result.name, result]));
  const core = byName.get(coreName);
  const reference = byName.get(referenceName);
  assert.ok(core && reference, "Both core and js-cookie measurements are required");
  const isSmaller = core.gzip < reference.gzip;
  const checkSize = process.argv.includes("--check");
  const sizeMessage = `Core bundle must beat ${referenceName}: ${core.gzip} >= ${reference.gzip} B gzip`;
  if (checkSize) assert.ok(isSmaller, sizeMessage);
  if (!isSmaller)
    process.stdout.write(`Target not met: ${core.gzip} >= ${reference.gzip} B gzip.\n`);
}

async function measureTarget(target: Target): Promise<Result> {
  const options = await getInputOptions(target);
  const bundle = await rolldown(options);
  try {
    const { output } = await bundle.generate({ format: "esm", minify: true, sourcemap: false });
    assert.strictEqual(output.length, 1, "Measure the complete bundle");
    const chunk = output[0];
    assert.strictEqual(chunk.type, "chunk");
    const raw = Buffer.byteLength(chunk.code);
    const gzip = gzipSync(chunk.code).byteLength;
    const brotli = brotliCompressSync(chunk.code).byteLength;
    return { name: target.name, raw, gzip, brotli };
  } finally {
    await bundle.close();
  }
}

async function getInputOptions(target: Target): Promise<InputOptions> {
  const isRemote = target.input.startsWith("https:");
  if (!isRemote) {
    const sourceUrl = new URL(target.input, rootUrl);
    const input = fileURLToPath(sourceUrl);
    return { input, platform: "browser", treeshake: true };
  }
  const source = await readRemoteSource(target.input);
  const plugin = sourcePlugin(source);
  return {
    input: "published-js-cookie.mjs",
    plugins: [plugin],
    platform: "browser",
    treeshake: true,
  };
}

async function readRemoteSource(url: string) {
  const signal = AbortSignal.timeout(10000);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return response.text();
}

function sourcePlugin(source: string): Plugin {
  const moduleId = "published-js-cookie.mjs";
  return {
    name: "published-js-cookie",
    resolveId(id) {
      if (id === moduleId) return id;
    },
    load(id) {
      if (id === moduleId) return source;
    },
  };
}

function writeRow(result: Result) {
  process.stdout.write(`| ${result.name} | ${result.raw} | ${result.gzip} | ${result.brotli} |\n`);
}

await main();
