import { spawnSync } from "node:child_process";
import { log } from "node:console";
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type HookName = keyof typeof HOOKS;
type HookStats = { installed: number; skipped: number; updated: number };

const HOOKS_DIR = ".git/hooks";
const MANAGED_HOOK_MARKER = "mini-cookies-managed-hook";

const PRE_COMMIT = `#!/bin/sh
# ${MANAGED_HOOK_MARKER}
set -eu

validate() {
  echo 'Running pre-commit checks...'
  if pnpm run validate; then
    echo 'All pre-commit checks passed'
  else
    echo 'Pre-commit checks failed' >&2
    exit 1
  fi
}

validate
`;

const COMMIT_MSG = `#!/bin/sh
# ${MANAGED_HOOK_MARKER}
set -eu

validate_commit_message() {
  commit_msg_file="\${1:?Missing commit message file}"
  commit_msg=$(head -n 1 "$commit_msg_file")
  merge_message_pattern='^Merge (branch(es)?|remote-tracking branch(es)?|tag(s)?|commit(s)?|pull request) .+'
  if printf '%s\\n' "$commit_msg" | grep -Eq "$merge_message_pattern"; then
    echo 'Merge commit message is valid'
    return
  fi
  if [ "\${#commit_msg}" -gt 120 ]; then
    echo 'Commit header must not exceed 120 characters' >&2
    exit 1
  fi
  validate_commit_format "$commit_msg"
  echo 'Commit message is valid'
}

validate_commit_format() {
  message_pattern='^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)([(][^)]+[)])?!?: [[:space:]]*[^[:space:]].*'
  if printf '%s\\n' "$1" | grep -Eq "$message_pattern"; then
    return
  fi
  echo 'Expected format: <type>(<scope>): <message> (scope and ! are optional)' >&2
  echo 'Types: feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert' >&2
  exit 1
}

validate_commit_message "$1"
`;

const POST_MERGE = `#!/bin/sh
# ${MANAGED_HOOK_MARKER}
set -eu

post_merge() {
  echo 'Running post-merge checks...'
  changed_files=$(git diff-tree -r --name-only --no-commit-id ORIG_HEAD HEAD)
  if dependencies_changed "$changed_files"; then
    echo 'Dependencies changed, running pnpm install...'
    pnpm install --frozen-lockfile
    echo 'Dependencies updated'
    return
  fi
  echo 'No dependency changes detected'
}

dependencies_changed() {
  for dependency_file in pnpm-lock.yaml package.json pnpm-workspace.yaml; do
    if printf '%s\\n' "$1" | grep -Fqx "$dependency_file"; then
      return 0
    fi
  done
  return 1
}

post_merge
`;

export const HOOKS = {
  "pre-commit": PRE_COMMIT,
  "commit-msg": COMMIT_MSG,
  "post-merge": POST_MERGE,
} as const;

export function installHook(name: HookName, stats: HookStats, directory = HOOKS_DIR): HookStats {
  const path = join(directory, name);
  if (existsSync(path)) return updateHook(name, stats, directory);
  writeHook(path, HOOKS[name]);
  log(`Installed ${name} hook`);
  return incrementStat(stats, "installed");
}

function installHooks(): void {
  const isCI = process.env.CI === "true" || process.env.CI === "1";
  if (isCI) return log("CI environment detected, skipping hook installation");
  const hasGitDirectory = existsSync(".git") && statSync(".git").isDirectory();
  if (!hasGitDirectory) return log("No .git directory, skipping hook installation");
  if (!prepareHooksDirectory()) return;
  const hookNames = Object.keys(HOOKS) as HookName[];
  const initialStats = { installed: 0, skipped: 0, updated: 0 };
  const hookStats = hookNames.reduce((stats, name) => installHook(name, stats), initialStats);
  printHookStats(hookStats);
}

function prepareHooksDirectory(): boolean {
  removeLocalHuskyPath();
  const hooksPath = readHooksPath();
  if (hooksPath) {
    log(`Custom hooks path preserved: ${hooksPath}; skipping hook installation`);
    return false;
  }
  mkdirSync(HOOKS_DIR, { recursive: true });
  return true;
}

function removeLocalHuskyPath(): void {
  const hooksPath = readHooksPath(["--local"]);
  if (hooksPath !== ".husky/_") return;
  unsetHooksPath();
  log("Removed husky hooks path configuration");
}

function readHooksPath(scope: readonly string[] = []): string {
  const result = runGitConfig([...scope, "--get", "core.hooksPath"]);
  if (result.status === 1) return "";
  if (result.status !== 0) throw new Error(result.stderr || "Unable to read core.hooksPath");
  return result.stdout.trim();
}

function unsetHooksPath(): void {
  const result = runGitConfig(["--local", "--unset", "core.hooksPath"]);
  if (result.status === 0) return;
  const message = result.stderr.trim() || "Unable to unset core.hooksPath";
  throw new Error(message);
}

function runGitConfig(args: readonly string[]) {
  return spawnSync("git", ["config", ...args], { encoding: "utf8" });
}

function updateHook(name: HookName, stats: HookStats, directory: string): HookStats {
  const path = join(directory, name);
  const content = HOOKS[name];
  const existing = readFileSync(path, "utf8");
  const canUpdate = existing.includes(MANAGED_HOOK_MARKER);
  const shouldSkip = !canUpdate || existing === content;
  if (shouldSkip) return incrementStat(stats, "skipped");
  writeHook(path, content);
  log(`Updated ${name} hook`);
  return incrementStat(stats, "updated");
}

function writeHook(path: string, content: string): void {
  writeFileSync(path, content, { mode: 0o755 });
  chmodSync(path, 0o755);
}

function incrementStat(stats: HookStats, key: keyof HookStats): HookStats {
  const count = stats[key] + 1;
  return { ...stats, [key]: count };
}

function printHookStats(stats: HookStats): void {
  const { installed, skipped, updated } = stats;
  if (installed > 0) log(`Installed ${installed} git hook(s)`);
  if (updated > 0) log(`Updated ${updated} git hook(s)`);
  if (skipped > 0) log(`Skipped ${skipped} existing hook(s)`);
}

if (import.meta.main) installHooks();
