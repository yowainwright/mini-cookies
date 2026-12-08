import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { GitResult, ReleaseRunner } from "./types.ts";
import { createRunner, runCommand } from "./utils.ts";

type PublishOptions = {
  tarball: string;
  name: string;
  version: string;
  tag: string;
  runner?: ReleaseRunner;
};

export function publishPackage({
  tarball,
  name,
  version,
  tag,
  runner = createRunner(process.cwd()),
}: PublishOptions) {
  const specifier = `${name}@${version}`;
  const result = runner("npm", ["view", specifier, "dist.integrity", "--json"]);
  if (result.status === 0) {
    verifyPublishedPackage(tarball, result.stdout);
    return "already-published";
  }
  if (!isMissingVersion(result))
    throw new Error(result.stderr || result.stdout || "Unable to query npm");
  runCommand(runner, "npm", [
    "publish",
    tarball,
    "--provenance",
    "--access",
    "public",
    "--tag",
    tag,
  ]);
  return "published";
}

function verifyPublishedPackage(tarball: string, output: string) {
  const parsed: unknown = JSON.parse(output);
  const isSingleResult = Array.isArray(parsed) && parsed.length === 1;
  const integrity = isSingleResult ? parsed[0] : parsed;
  const digest = createHash("sha512").update(readFileSync(tarball)).digest("base64");
  if (integrity === `sha512-${digest}`) return;
  throw new Error("Published npm package does not match the release tarball");
}

function isMissingVersion(result: GitResult): boolean {
  const output = result.stdout || result.stderr;
  try {
    const error = JSON.parse(output) as { error?: { code?: string } };
    return error.error?.code === "E404";
  } catch {
    return false;
  }
}

if (import.meta.main) {
  try {
    const [tarball, version, tag] = process.argv.slice(2);
    const hasPublishArguments = Boolean(tarball && version && tag);
    if (!hasPublishArguments) throw new Error("Usage: publish.ts <tarball> <version> <dist-tag>");
    const manifest = JSON.parse(readFileSync("package.json", "utf8")) as { name: string };
    const status = publishPackage({ tarball, name: manifest.name, version, tag });
    process.stdout.write(`${manifest.name}@${version}: ${status}\n`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}
