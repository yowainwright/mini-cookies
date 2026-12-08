import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  statSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { HOOKS, installHook } from "../../../../scripts/setup/install-hooks.ts";

const projectPath = fileURLToPath(new URL("../../../../", import.meta.url));
const installerPath = fileURLToPath(
  new URL("../../../../scripts/setup/install-hooks.ts", import.meta.url),
);
const initialStats = { installed: 0, skipped: 0, updated: 0 };

it("installs executable native hooks", (t) => {
  const directory = fixture(t);
  const stats = installHook("pre-commit", initialStats, directory);
  const path = join(directory, "pre-commit");
  assert.strictEqual(readFileSync(path, "utf8"), HOOKS["pre-commit"]);
  assert.strictEqual(statSync(path).mode & 0o777, 0o755);
  assert.deepStrictEqual(stats, { installed: 1, skipped: 0, updated: 0 });
});

it("preserves unmanaged hooks even when they use a familiar status message", (t) => {
  const directory = fixture(t);
  const path = join(directory, "pre-commit");
  const content = "#!/bin/sh\necho 'Running pre-commit checks...'\nexit 1\n";
  writeFileSync(path, content);
  const stats = installHook("pre-commit", initialStats, directory);
  assert.strictEqual(readFileSync(path, "utf8"), content);
  assert.strictEqual(stats.skipped, 1);
});

it("updates only hooks owned by mini-cookies", (t) => {
  const directory = fixture(t);
  const path = join(directory, "pre-commit");
  writeFileSync(path, "#!/bin/sh\n# mini-cookies-managed-hook\nexit 0\n");
  const stats = installHook("pre-commit", initialStats, directory);
  assert.strictEqual(readFileSync(path, "utf8"), HOOKS["pre-commit"]);
  assert.strictEqual(stats.updated, 1);
});

it("skips hook installation in CI", (t) => {
  const cwd = fixture(t);
  const env = { ...process.env, CI: "true" };
  const result = spawnSync(process.execPath, [installerPath], { cwd, env, encoding: "utf8" });
  assert.strictEqual(result.status, 0, result.stderr);
  assert.match(result.stdout, /CI environment detected/);
  assert.strictEqual(existsSync(join(cwd, ".git")), false);
});

it("skips linked worktrees without treating their .git file as a directory", (t) => {
  const cwd = fixture(t);
  writeFileSync(join(cwd, ".git"), "gitdir: ../main/.git/worktrees/test");
  const env = { ...process.env, CI: "false" };
  const result = spawnSync(process.execPath, [installerPath], { cwd, env, encoding: "utf8" });
  assert.strictEqual(result.status, 0, result.stderr);
  assert.match(result.stdout, /skipping hook installation/);
});

[".husky/_", "/custom/hooks"].forEach((hooksPath) => {
  it(`preserves an inherited hooks path: ${hooksPath}`, (t) => {
    const cwd = fixture(t);
    mkdirSync(join(cwd, ".git"));
    const env = { ...commandEnvironment(cwd), CI: "false", HOOKS_PATH: hooksPath };
    const source = `case "$*" in
  "config --local --get core.hooksPath") exit 1 ;;
  "config --get core.hooksPath") printf "%s" "$HOOKS_PATH" ;;
  *) exit 2 ;;
esac`;
    writeCommand(cwd, "git", source);
    const result = spawnSync(process.execPath, [installerPath], { cwd, env, encoding: "utf8" });
    assert.strictEqual(result.status, 0, result.stderr);
    assert.match(result.stdout, /Custom hooks path preserved/);
    assert.strictEqual(existsSync(join(cwd, ".git/hooks")), false);
  });
});

it("migrates a local Husky path and installs all native hooks", (t) => {
  const cwd = fixture(t);
  mkdirSync(join(cwd, ".git"));
  const env = { ...commandEnvironment(cwd), CI: "false" };
  const source = `case "$*" in
  "config --local --get core.hooksPath") printf "%s" ".husky/_" ;;
  "config --local --unset core.hooksPath") printf "%s" "$*" > "$COMMAND_LOG" ;;
  "config --get core.hooksPath") exit 1 ;;
  *) exit 2 ;;
esac`;
  writeCommand(cwd, "git", source);
  const result = spawnSync(process.execPath, [installerPath], { cwd, env, encoding: "utf8" });
  assert.strictEqual(result.status, 0, result.stderr);
  assert.strictEqual(
    readFileSync(env.COMMAND_LOG, "utf8"),
    "config --local --unset core.hooksPath",
  );
  Object.entries(HOOKS).forEach(([name, content]) => {
    assert.strictEqual(readFileSync(join(cwd, ".git/hooks", name), "utf8"), content);
  });
});

[
  "fix: preserve cookie values",
  "feat(core): add an option",
  "feat!: change the API",
  "feat(core)!: change the API",
  "Merge branch 'main'",
  "Merge pull request #1 from owner/branch",
].forEach((message) => {
  it(`accepts commit header: ${message}`, (t) => {
    const result = commitMessage(t, message);
    assert.strictEqual(result.status, 0, result.stderr);
  });
});

["", "untyped message", "unknown: message", "fix: ", "fix:   ", `fix: ${"a".repeat(116)}`].forEach(
  (message) => {
    it(`rejects invalid commit header: ${JSON.stringify(message)}`, (t) => {
      const result = commitMessage(t, message);
      assert.strictEqual(result.status, 1, result.stdout);
    });
  },
);

[0, 1].forEach((status) => {
  it(`propagates validation exit status ${status} from pre-commit`, (t) => {
    const directory = fixture(t);
    const env = commandEnvironment(directory);
    writeCommand(directory, "pnpm", `printf '%s' "$*" > "$COMMAND_LOG"\nexit ${status}`);
    const result = spawnSync("sh", ["-c", HOOKS["pre-commit"]], {
      cwd: directory,
      env,
      encoding: "utf8",
    });
    assert.strictEqual(result.status, status, result.stderr);
    assert.strictEqual(readFileSync(env.COMMAND_LOG, "utf8"), "run validate");
  });
});

["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"].forEach((file) => {
  it(`installs the committed lockfile after merging ${file}`, (t) => {
    const result = postMerge(t, file);
    assert.strictEqual(result.status, 0, result.stderr);
    assert.strictEqual(result.command, "install --frozen-lockfile");
  });
});

it("skips installation when a merge changes only source files", (t) => {
  const result = postMerge(t, "src/index.ts");
  assert.strictEqual(result.status, 0, result.stderr);
  assert.strictEqual(result.command, undefined);
});

it("stops post-merge when Git cannot identify changed files", (t) => {
  const result = postMerge(t, "package.json", 1);
  assert.strictEqual(result.status, 1);
  assert.strictEqual(result.command, undefined);
});

function commitMessage(t: TestContext, message: string) {
  const cwd = fixture(t);
  const path = join(cwd, "message.txt");
  writeFileSync(path, message);
  const args = ["-c", HOOKS["commit-msg"], "commit-msg", path];
  return spawnSync("sh", args, { cwd, encoding: "utf8" });
}

function postMerge(t: TestContext, file: string, gitStatus = 0) {
  const cwd = fixture(t);
  const env = { ...commandEnvironment(cwd), CHANGED_FILE: file };
  writeCommand(cwd, "git", `printf '%s\\n' "$CHANGED_FILE"\nexit ${gitStatus}`);
  writeCommand(cwd, "pnpm", 'printf "%s" "$*" > "$COMMAND_LOG"');
  const result = spawnSync("sh", ["-c", HOOKS["post-merge"]], { cwd, env, encoding: "utf8" });
  const command = existsSync(env.COMMAND_LOG) ? readFileSync(env.COMMAND_LOG, "utf8") : undefined;
  return { ...result, command };
}

function commandEnvironment(directory: string) {
  const PATH = `${directory}:${process.env.PATH}`;
  const COMMAND_LOG = join(directory, "command.txt");
  return { ...process.env, PATH, COMMAND_LOG };
}

function writeCommand(directory: string, name: string, source: string) {
  const path = join(directory, name);
  writeFileSync(path, `#!/bin/sh\n${source}\n`, { mode: 0o755 });
}

function fixture(t: TestContext) {
  const directory = mkdtempSync(join(projectPath, ".hook-test-"));
  t.after(() => {
    rmSync(directory, { recursive: true, force: true });
  });
  return directory;
}
