// Works out the next version from the Conventional Commits since the last
// v* tag, and with --write updates package.json and CHANGELOG.md.
//   npm run release            show the next version and its changelog entry
//   npm run release -- --write write them; then commit and tag (printed below)
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bumpFor, nextVersion, parseCommit } from "./conventional.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8" }).stdout.trim();

const lastTag = git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*");
const range = lastTag === "" ? "HEAD" : `${lastTag}..HEAD`;
const messages = git("log", "--format=%B%x00", range)
    .split("\0")
    .map((m) => m.trim())
    .filter(Boolean);

const pkgPath = join(root, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
// Before the first tag the base is 0.0.0. A version ahead of the base means a
// release was written but not tagged yet; running again would bump twice.
const base = lastTag === "" ? "0.0.0" : lastTag.slice(1);
if (pkg.version !== base) {
    fail(`package.json is at ${pkg.version}, the last release is ${base}: tag it first.`);
}
const bump = bumpFor(messages, Number(pkg.version.split(".")[0]));
if (bump === null) {
    console.log(`No feat, fix, perf or breaking commits since ${lastTag || "the start"}.`);
    process.exit(0);
}

const version = nextVersion(pkg.version, bump);
const entry = changelogEntry(version, messages);
console.log(`${pkg.version} -> ${version} (${bump})\n\n${entry}`);

if (process.argv[2] === "--write") {
    writeChangelog(entry);
    // npm version updates package.json and package-lock.json together.
    const npm = spawnSync("npm", ["version", version, "--no-git-tag-version"], { cwd: root });
    if (npm.status !== 0) fail(`npm version ${version} failed:\n${npm.stderr}`);
    console.log(
        `Next: git add package.json package-lock.json CHANGELOG.md && ` +
            `git commit -m "chore(release): v${version}" && git tag v${version}`,
    );
}

function changelogEntry(next, list) {
    const parsed = list.map(parseCommit).filter((c) => c.type !== undefined);
    const sections = [
        ["Breaking changes", parsed.filter((c) => c.breaking)],
        ["Features", parsed.filter((c) => c.type === "feat" && !c.breaking)],
        ["Fixes", parsed.filter((c) => (c.type === "fix" || c.type === "perf") && !c.breaking)],
    ];
    const body = sections
        .filter(([, items]) => items.length > 0)
        .map(([title, items]) => `### ${title}\n\n${items.map(line).join("\n")}\n`)
        .join("\n");
    return `## ${next} (${new Date().toISOString().slice(0, 10)})\n\n${body}`;
}

function writeChangelog(entry) {
    const logPath = join(root, "CHANGELOG.md");
    const old = existsSync(logPath) ? readFileSync(logPath, "utf8") : "# Changelog\n";
    const title = /^# [^\n]*\r?\n/.exec(old);
    if (title === null) fail("CHANGELOG.md must start with a # title line.");
    writeFileSync(logPath, `${title[0]}\n${entry}${old.slice(title[0].length)}`);
}

function fail(message) {
    console.error(message);
    process.exit(1);
}

function line(commit) {
    return `- ${commit.scope ? `**${commit.scope}:** ` : ""}${commit.subject}`;
}
