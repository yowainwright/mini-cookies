import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildReleaseItArgs,
  parseArgs,
  parseTagArgs,
  runRelease,
  runReleaseTag,
  type ReleaseRunner,
} from "../../../../scripts/release/index.ts";
import type { PullRequestState } from "../../../../scripts/release/types.ts";

[[], ["--help"], ["-h"]].forEach((args) => {
  it(`shows safe release help for ${JSON.stringify(args)} without Git access`, () => {
    const script = fileURLToPath(new URL("../../../../scripts/release/index.ts", import.meta.url));
    const env = { ...process.env, PATH: "", NODE_OPTIONS: "" };
    const result = spawnSync(process.execPath, [script, ...args], { env, encoding: "utf8" });
    assert.strictEqual(result.status, 0, result.stderr);
    assert.match(result.stdout, /pnpm run release:major:beta/);
    assert.match(result.stdout, /pnpm run release:major/);
    assert.match(result.stdout, /merge/i);
    assert.doesNotMatch(result.stdout, /release:[a-z:]*dry/);
  });
});

it("rejects mistyped preview options before a release can start", () => {
  assert.throws(() => parseArgs(["--increment=major", "--dryrun"]), /Unknown release option/);
  assert.throws(() => parseTagArgs(["--dryrun"]), /Unknown tag option/);
});

it("keeps release-it from tagging or pushing before the release PR merges", () => {
  const args = new Set(buildReleaseItArgs({ increment: "major" }));
  assert.ok(args.has("--increment=major"));
  assert.ok(args.has("--git.tag=false"));
  assert.ok(args.has("--git.push=false"));
});

it("accepts stable increments and prerelease identifiers", () => {
  assert.strictEqual(parseArgs(["--increment=major"]).increment, "major");
  assert.strictEqual(parseArgs(["--preRelease=beta"]).preRelease, "beta");
  assert.throws(() => parseArgs(["--preRelease=nightly"]), /Invalid prerelease/);
  assert.throws(() => parseArgs(["--no-wait"]), /cannot safely tag/);
});

it("starts a beta for the selected release size", () => {
  const options = parseArgs(["--increment=major", "--preRelease=beta"]);
  const args = new Set(buildReleaseItArgs(options));
  assert.ok(args.has("--increment=major"));
  assert.ok(args.has("--preRelease=beta"));
});

it("requires a release size when starting beta from a stable version", () => {
  const runner = releaseRunnerWithVersion("1.0.1");
  const release = () => runRelease({ preRelease: "beta", packageVersion: "1.0.1", runner });
  assert.throws(release, /release:major:beta/);
});

it("continues the current beta without selecting another release size", async (t) => {
  const runner = releaseRunner(t, "2.0.0-beta.1");
  const logger = { log() {}, error() {}, warn() {} };
  await runRelease({ preRelease: "beta", packageVersion: "2.0.0-beta.0", runner, logger });
  const commands = runner.mock.calls.map(({ arguments: [command, args] }) => [command, ...args]);
  const bump = commands.find(
    ([command, version]) => command.includes("release-it") && version === "2.0.0-beta.1",
  );
  assert.ok(bump);
  assert.ok(bump.includes("--preRelease=beta"));
  assert.strictEqual(
    bump.some((arg) => arg.startsWith("--increment=")),
    false,
  );
});

it("rejects a dirty working tree before invoking release-it", () => {
  let calls: string[][] = [];
  const runner: ReleaseRunner = (command, args) => {
    calls = calls.concat([[command, ...args]]);
    const stdout = args[0] === "branch" ? "main" : " M src/index.ts";
    return { status: 0, stdout, stderr: "" };
  };
  assert.throws(() => runRelease({ increment: "major", runner }), /must be clean/);
  assert.strictEqual(
    calls.some(([command]) => command.includes("release-it")),
    false,
  );
});

it("previews a major release without creating branches, PRs, or tags", async (t) => {
  const runner = releaseRunner(t);
  const logger = { log: t.mock.fn(), error() {}, warn() {} };
  await runRelease({ increment: "major", dryRun: true, runner, logger });
  assert.match(String(logger.log.mock.calls[0].arguments[0]), /release\/v2\.0\.0/);
  const mutations = runner.mock.calls.filter(({ arguments: [command, args] }) => {
    const changesGit = ["switch", "push", "tag"].includes(args[0]);
    const mutates = command === "gh" || changesGit;
    return mutates;
  });
  assert.deepStrictEqual(mutations, []);
});

it("tags the merged release commit rather than a newer main commit", async (t) => {
  const runner = releaseRunner(t);
  const logger = { log() {}, error() {}, warn() {} };
  await runRelease({ increment: "major", runner, logger });
  const commands = runner.mock.calls.map(({ arguments: [command, args] }) => [command, ...args]);
  const tag = commands.find(([, action]) => action === "tag");
  assert.deepStrictEqual(tag, [
    "git",
    "tag",
    "--annotate",
    "v2.0.0",
    "--message",
    "Release 2.0.0",
    mergedCommit,
  ]);
});

it("previews an existing version tag without writing it", (t) => {
  const runner = releaseRunner(t);
  const git = (args: readonly string[]) => runner("git", args);
  const logger = { log() {}, error() {} };
  runReleaseTag({ version: "2.0.0", dryRun: true, git, logger });
  const commands = new Set(runner.mock.calls.map(({ arguments: [, args] }) => args[0]));
  assert.strictEqual(commands.has("tag"), false);
  assert.strictEqual(commands.has("push"), false);
});

it("waits for checks, merges the PR, and tags only after merge completion", async (t) => {
  const states = [openState, readyState, readyState, mergedState];
  const runner = releaseRunnerWithStates(t, states);
  await runRelease(releaseOptions(runner));
  const commands = runner.mock.calls.map(({ arguments: [command, args] }) => [command, ...args]);
  const merge = commands.findIndex(([command, , action]) => command === "gh" && action === "merge");
  const tag = commands.findIndex(([command, action]) => command === "git" && action === "tag");
  assert.ok(merge >= 0);
  assert.ok(tag > merge);
  assert.deepStrictEqual(commands[merge], [
    "gh",
    "pr",
    "merge",
    "--squash",
    "--delete-branch",
    prUrl,
  ]);
  assert.strictEqual(commands[tag].at(-1), mergedCommit);
});

it("updates a behind branch before merging and tagging", async (t) => {
  const behindState = { ...openState, mergeStateStatus: "BEHIND" };
  const runner = releaseRunnerWithStates(t, [behindState, readyState, mergedState]);
  await runRelease(releaseOptions(runner));
  const commands = runner.mock.calls.map(({ arguments: [command, args] }) => [command, ...args]);
  const update = commands.findIndex(
    ([command, , action]) => command === "gh" && action === "update-branch",
  );
  const merge = commands.findIndex(([command, , action]) => command === "gh" && action === "merge");
  assert.ok(update >= 0);
  assert.ok(merge > update);
  assert.deepStrictEqual(commands[update], ["gh", "pr", "update-branch", prUrl]);
});

it("stops on merge conflicts without merging or tagging", async (t) => {
  const dirtyState = { ...openState, mergeStateStatus: "DIRTY" };
  const runner = releaseRunnerWithStates(t, [dirtyState]);
  const release = Promise.resolve(runRelease(releaseOptions(runner)));
  await assert.rejects(release, /merge conflicts/);
  assertNoMergeOrTag(runner);
});

it("stops when the release PR is closed without merging", async (t) => {
  const closedState = { state: "CLOSED" };
  const runner = releaseRunnerWithStates(t, [closedState]);
  const release = Promise.resolve(runRelease(releaseOptions(runner)));
  await assert.rejects(release, /closed without merging/);
  assertNoMergeOrTag(runner);
});

it("times out while waiting for checks without merging or tagging", async (t) => {
  let now = 0;
  t.mock.method(Date, "now", () => now);
  const advanceClock = () => {
    now += 60_001;
  };
  const runner = releaseRunnerWithStates(t, [openState], advanceClock);
  const release = Promise.resolve(runRelease(releaseOptions(runner)));
  await assert.rejects(release, /Timed out/);
  assertNoMergeOrTag(runner);
});

it("does not tag when the merge command fails", async (t) => {
  const runner = releaseRunnerWithStates(t, [readyState]);
  const failsMerge: ReleaseRunner = (command, args) => {
    const merges = command === "gh" && args[1] === "merge";
    if (merges) return { status: 1, stdout: "", stderr: "merge denied" };
    return runner(command, args);
  };
  const release = Promise.resolve(runRelease(releaseOptions(failsMerge)));
  await assert.rejects(release, /merge denied/);
  assertNoMergeOrTag(runner);
});

it("times out after requesting a merge without tagging", async (t) => {
  let now = 0;
  let reads = 0;
  t.mock.method(Date, "now", () => now);
  const advanceClock = () => {
    reads += 1;
    if (reads > 1) now = 60_001;
  };
  const runner = releaseRunnerWithStates(t, [readyState], advanceClock);
  const release = Promise.resolve(runRelease(releaseOptions(runner)));
  await assert.rejects(release, /Timed out/);
  const actions = new Set(
    runner.mock.calls.map(({ arguments: [command, args] }) => `${command}:${args[0]}:${args[1]}`),
  );
  assert.strictEqual(actions.has("gh:pr:merge"), true);
  assert.strictEqual(actions.has("git:tag:--annotate"), false);
});

const mergedCommit = "b".repeat(40);
const mainCommit = "a".repeat(40);
const prUrl = "https://github.com/yowainwright/mini-cookies/pull/999";
const openState = { state: "OPEN", mergeStateStatus: "BLOCKED" };
const readyState = { state: "OPEN", mergeStateStatus: "CLEAN" };
const mergedState = { state: "MERGED", mergedAt: "2026-12-05", mergeCommit: { oid: mergedCommit } };

function releaseOptions(runner: ReleaseRunner) {
  const logger = { log() {}, error() {}, warn() {} };
  return { increment: "major" as const, runner, logger, pollIntervalMs: 0, timeoutMinutes: 1 };
}

function releaseRunnerWithStates(
  t: TestContext,
  states: readonly PullRequestState[],
  onRead = () => {},
) {
  const fallback = releaseRunnerWithVersion("2.0.0");
  let reads = 0;
  let merged = false;
  const respond: ReleaseRunner = (command, args) => {
    const readsState = command === "gh" && args[1] === "view";
    if (!readsState) {
      const tags = isTagCommand(command, args);
      if (tags) assert.ok(merged, "Must merge before tagging");
      return fallback(command, args);
    }
    const state = states[Math.min(reads, states.length - 1)];
    reads += 1;
    merged = Boolean(state.mergedAt);
    onRead();
    return success(JSON.stringify(state));
  };
  return t.mock.fn(respond);
}

function assertNoMergeOrTag(runner: ReturnType<typeof releaseRunnerWithStates>) {
  const unsafe = runner.mock.calls.filter(({ arguments: [command, args] }) => {
    const merges = command === "gh" && args[1] === "merge";
    const tags = isTagCommand(command, args);
    return merges || tags;
  });
  assert.deepStrictEqual(unsafe, []);
}

function isTagCommand(command: string, args: readonly string[]): boolean {
  if (command !== "git") return false;
  if (args[0] === "tag") return true;
  if (args[0] !== "push") return false;
  return args.some((arg) => arg.startsWith("refs/tags/"));
}

function releaseRunner(t: TestContext, version = "2.0.0") {
  return t.mock.fn(releaseRunnerWithVersion(version));
}

function releaseRunnerWithVersion(version: string): ReleaseRunner {
  return (command, args) => {
    if (command === "./node_modules/.bin/release-it") return success(version);
    if (command === "gh") return pullRequestResponse(args);
    const key = args.join(" ");
    if (key === "branch --show-current") return success("main");
    const readsMain = key === "rev-parse HEAD" || key === "rev-parse origin/main";
    if (readsMain) return success(mainCommit);
    if (key.startsWith("rev-parse -q --verify")) return { status: 1, stdout: "", stderr: "" };
    if (key.startsWith("ls-remote --exit-code")) return { status: 2, stdout: "", stderr: "" };
    return success();
  };
}

function pullRequestResponse(args: readonly string[]) {
  if (args[1] === "create") return success("https://github.com/yowainwright/mini-cookies/pull/999");
  const state = { state: "MERGED", mergedAt: "2026-12-05", mergeCommit: { oid: mergedCommit } };
  return success(JSON.stringify(state));
}

function success(stdout = "") {
  return { status: 0, stdout, stderr: "" };
}
