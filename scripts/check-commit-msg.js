// Checks commit messages against Conventional Commits.
//   node scripts/check-commit-msg.js <file>   commit-msg hook: the message in <file>
//   node scripts/check-commit-msg.js --branch every commit on this branch not on main
//                                             (catches commits made without the hook)
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseCommit, TYPES } from "./conventional.js";

const git = (...args) => spawnSync("git", args, { encoding: "utf8" });

const messages = process.argv[2] === "--branch" ? branchMessages() : [hookMessage(process.argv[2])];
const bad = messages
    .map((message) => ({ message, problem: parseCommit(message).problem }))
    .filter((r) => r.problem !== undefined);
for (const { message, problem } of bad) {
    console.error(`Commit message rejected: ${problem}.\n    ${message.split(/\r?\n/, 1)[0]}`);
}
if (bad.length > 0) {
    console.error(`Use "type(scope): subject", type one of ${TYPES.join(", ")}.`);
    console.error('Example: "fix(core): keep the zone when a range crosses DST"');
    process.exit(1);
}

/** The message git will store, without the comment lines git strips. */
function hookMessage(file) {
    return readFileSync(file ?? "", "utf8")
        .split(/\r?\n/)
        .filter((l) => !l.startsWith("#"))
        .join("\n")
        .trim();
}

function branchMessages() {
    const base = git("merge-base", "HEAD", "origin/main");
    if (base.status !== 0) return []; // no main to compare with, e.g. a fresh clone
    const log = git("log", "--format=%B%x00", `${base.stdout.trim()}..HEAD`);
    return log.stdout
        .split("\0")
        .map((m) => m.trim())
        .filter(Boolean);
}
