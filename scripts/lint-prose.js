// Checks repo prose against ASD-STE100 rules with the vendored ste-lint.py.
//   node scripts/lint-prose.js                  every tracked .md file
//   node scripts/lint-prose.js --message <file> a commit message body (commit-msg hook)
//   node scripts/lint-prose.js --pr-body <file> a PR body (check-pr-body hook): the
//                                               template's headings, then STE
// The default run also checks the comments in src/**/*.ts, as a ratchet on
// hard hits (scripts/prose-baseline.json): new hits fail, fixed ones lower it.
// Hard rules (semicolons, sentences over 25 words, ...) fail. Advisory ones
// (passive voice, compound tenses) are printed only.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { commentLayer, selfTest } from "./comments.js";

// danyuchn/asd-ste100-skill at c5026c9, scripts/ste-lint.py, unchanged (MIT, see ste-lint.LICENSE).
const LINTER = fileURLToPath(new URL("vendor/ste-lint.py", import.meta.url));
const PINNED_SHA256 = "2a599c6b42e1d4daa85aaf189a4c51d375a6dc18b9c3d94558db80d9c11ee673";
const root = fileURLToPath(new URL("..", import.meta.url));

function fail(message) {
    console.error(message);
    process.exit(1);
}

const actual = createHash("sha256").update(readFileSync(LINTER)).digest("hex");
if (actual !== PINNED_SHA256) {
    fail(
        "scripts/vendor/ste-lint.py differs from the pinned copy.\n" +
            "Fix: restore it from danyuchn/asd-ste100-skill at c5026c9, or ask the person to pin a new version.",
    );
}

/** Runs the linter; python3 -I keeps it from loading modules from the repo. */
function lint(args, input) {
    const run = spawnSync("python3", ["-I", LINTER, ...args], {
        cwd: root,
        input,
        stdio: [input === undefined ? "ignore" : "pipe", "inherit", "inherit"],
    });
    if (run.error)
        fail("python3 not found. Fix: install Python 3 (macOS: xcode-select --install).");
    return run.status ?? 1;
}

// `git commit --verbose` puts the staged diff below this line. It is not prose.
const SCISSORS = /^# -+ >8 -+$/m;

/** The message body: no subject, comments, verbose diff or trailers (Co-Authored-By: ...). */
function messageBody(file) {
    const lines = readFileSync(file, "utf8")
        .split(SCISSORS)[0]
        .split(/\r?\n/)
        .filter((line) => !line.startsWith("#"));
    return lines
        .slice(1)
        .filter((line) => !/^[\w-]+: \S/.test(line))
        .join("\n")
        .trim();
}

function trackedMarkdown() {
    // -z: raw paths, without the quoting git applies to non-ASCII names.
    const run = spawnSync("git", ["ls-files", "-s", "-z", "*.md"], { cwd: root, encoding: "utf8" });
    // Mode 120000 is a symlink (AGENTS.md): its target is linted already.
    return run.stdout
        .split("\0")
        .filter((line) => line.length > 0 && !line.startsWith("120000"))
        .map((line) => line.split("\t")[1]);
}

function trackedSources() {
    const run = spawnSync("git", ["ls-files", "-z", "src/*.ts"], { cwd: root, encoding: "utf8" });
    return run.stdout.split("\0").filter((path) => path.length > 0);
}

const TEMPLATE = join(root, ".github", "pull_request_template.md");
const BASELINE = join(root, "scripts", "prose-baseline.json");

/** The "## " headings of the PR template, which every PR body must have. */
function templateHeadings() {
    return readFileSync(TEMPLATE, "utf8")
        .split(/\r?\n/)
        .filter((line) => line.startsWith("## "))
        .map((line) => line.trim());
}

function checkPrBody(file) {
    const body = readFileSync(file, "utf8");
    const lines = new Set(body.split(/\r?\n/).map((line) => line.trim()));
    const missing = templateHeadings().filter((heading) => !lines.has(heading));
    if (missing.length > 0)
        fail(
            `PR body lacks: ${missing.join(", ")}. Fix: use the headings of .github/pull_request_template.md.`,
        );
    if (lint([], body) !== 0)
        fail("PR body breaks STE. Fix: split long sentences, drop semicolons.");
}

/** Hard STE hits in source comments, each printed at its source line. */
function commentHits() {
    const problems = selfTest();
    if (problems.length > 0) fail(`scripts/comments.js self-test failed:\n${problems.join("\n")}`);
    const scratch = mkdtempSync(join(tmpdir(), "tsukihi-comments-"));
    try {
        const paths = trackedSources();
        for (const path of paths) {
            mkdirSync(join(scratch, dirname(path)), { recursive: true });
            writeFileSync(
                join(scratch, path),
                commentLayer(readFileSync(join(root, path), "utf8")),
            );
        }
        const run = spawnSync("python3", ["-I", LINTER, "--json", ...paths], {
            cwd: scratch,
            encoding: "utf8",
            maxBuffer: 64 * 1024 * 1024,
        });
        if (run.error)
            fail("python3 not found. Fix: install Python 3 (macOS: xcode-select --install).");
        return JSON.parse(run.stdout).violations.filter((v) => v.level !== "advisory");
    } finally {
        rmSync(scratch, { recursive: true, force: true });
    }
}

function checkComments() {
    const hits = commentHits();
    const baseline = JSON.parse(readFileSync(BASELINE, "utf8")).comments;
    if (hits.length > baseline) {
        for (const h of hits)
            console.error(`${h.file}:${h.line}:${h.col} ${h.rule}: ${h.message} [${h.match}]`);
        fail(
            `Comments: ${hits.length} hard STE hits, baseline ${baseline}. Fix the new ones above.`,
        );
    }
    if (hits.length < baseline)
        fail(
            `Comments: ${hits.length} hard STE hits, below baseline ${baseline}. Fix: set "comments" to ${hits.length} in scripts/prose-baseline.json.`,
        );
    console.log(`Comments: ${hits.length} hard STE hits (baseline ${baseline}).`);
}

if (process.argv[2] === "--message") {
    const body = messageBody(process.argv[3] ?? "");
    if (body.length > 0 && lint([], body) !== 0)
        fail("Commit message body breaks STE. Fix: split long sentences, drop semicolons.");
} else if (process.argv[2] === "--pr-body") {
    checkPrBody(process.argv[3] ?? "");
} else {
    if (lint(trackedMarkdown()) !== 0)
        fail("Prose breaks STE. Fix each hit above, or reword so the rule doesn't apply.");
    checkComments();
}
