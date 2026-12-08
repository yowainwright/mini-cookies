import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { publishPackage } from "../../../../scripts/release/publish.ts";
import type { GitResult, ReleaseRunner } from "../../../../scripts/release/types.ts";

it("publishes an absent version with provenance and the requested dist-tag", (t) => {
  const options = fixture(t);
  const missing = { status: 1, stdout: '{"error":{"code":"E404"}}', stderr: "" };
  const runner = publishRunner(t, missing);
  assert.strictEqual(publishPackage({ ...options, runner }), "published");
  const commands = runner.mock.calls.map(({ arguments: [command, args] }) => [command, ...args]);
  assert.deepStrictEqual(commands, [
    ["npm", "view", "mini-cookies@2.0.0-beta.0", "dist.integrity", "--json"],
    ["npm", "publish", options.tarball, "--provenance", "--access", "public", "--tag", "beta"],
  ]);
});

it("handles npm E404 metadata written to stderr", (t) => {
  const options = fixture(t);
  const missing = { status: 1, stdout: "", stderr: '{"error":{"code":"E404"}}' };
  const runner = publishRunner(t, missing);
  assert.strictEqual(publishPackage({ ...options, runner }), "published");
});

["scalar", "array"].forEach((format) => {
  it(`continues after a matching published tarball using ${format} npm output`, (t) => {
    const options = fixture(t);
    const integrity = createHash("sha512").update(tarballContent).digest("base64");
    const sri = `sha512-${integrity}`;
    const value = format === "array" ? [sri] : sri;
    const metadata = { status: 0, stdout: JSON.stringify(value), stderr: "" };
    const runner = publishRunner(t, metadata);
    assert.strictEqual(publishPackage({ ...options, runner }), "already-published");
    assert.strictEqual(runner.mock.callCount(), 1);
  });
});

it("refuses to skip publication when the existing tarball differs", (t) => {
  const options = fixture(t);
  const metadata = { status: 0, stdout: '"sha512-different"', stderr: "" };
  const runner = publishRunner(t, metadata);
  assert.throws(() => publishPackage({ ...options, runner }), /does not match/);
  assert.strictEqual(runner.mock.callCount(), 1);
});

["", "not JSON", "null", "{}", "[]"].forEach((stdout) => {
  it(`fails closed for unusable registry integrity: ${JSON.stringify(stdout)}`, (t) => {
    const options = fixture(t);
    const metadata = { status: 0, stdout, stderr: "" };
    const runner = publishRunner(t, metadata);
    assert.throws(() => publishPackage({ ...options, runner }));
    assert.strictEqual(runner.mock.callCount(), 1);
  });
});

it("does not publish when the registry query fails", (t) => {
  const options = fixture(t);
  const unavailable = { status: 1, stdout: "", stderr: "registry unavailable" };
  const runner = publishRunner(t, unavailable);
  assert.throws(() => publishPackage({ ...options, runner }), /registry unavailable/);
  assert.strictEqual(runner.mock.callCount(), 1);
});

it("propagates npm publication failures", (t) => {
  const options = fixture(t);
  const runner: ReleaseRunner = (_, args) => {
    if (args[0] === "view") return { status: 1, stdout: '{"error":{"code":"E404"}}', stderr: "" };
    return { status: 1, stdout: "", stderr: "publication denied" };
  };
  assert.throws(() => publishPackage({ ...options, runner }), /publication denied/);
});

const tarballContent = "packed mini-cookies release";

function fixture(t: TestContext) {
  const cache = join(process.cwd(), "node_modules/.cache");
  mkdirSync(cache, { recursive: true });
  const directory = mkdtempSync(join(cache, "release-publish-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const tarball = join(directory, "mini-cookies-2.0.0-beta.0.tgz");
  writeFileSync(tarball, tarballContent);
  return { tarball, name: "mini-cookies", version: "2.0.0-beta.0", tag: "beta" };
}

function publishRunner(t: TestContext, metadata: GitResult) {
  const run: ReleaseRunner = (_, args) => {
    if (args[0] === "view") return metadata;
    return { status: 0, stdout: "", stderr: "" };
  };
  return t.mock.fn(run);
}
