// PreToolUse: a PR body must have the headings of
// .github/pull_request_template.md and pass the STE prose check. `gh pr
// create --body` and `gh api` skip the template, so this hook reads the body
// instead. The body must come from a file, which the check can read.
import { spawnSync } from "node:child_process";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { denyBash, selfTest } from "./bash-hook.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));

// A command that creates or edits a pull request: gh pr create|edit, or
// gh api on repos/<owner>/<repo>/pulls or pulls/<n> (not its comments or reviews).
const PR_WRITE = [
    /\bgh\s+pr\s+(?:create|edit)\b/,
    /\bgh\s+api\b.*?\brepos\/[^/\s]+\/[^/\s]+\/pulls(?:\/\d+)?(?=["'\s]|$)/,
];
const BODY_FILE = [
    /--body-file[=\s]+(["']?)([^\s"']+)\1/,
    /(?:-F|--field)[=\s]+(["']?)body=@([^\s"']+)\1/,
    // gh pr takes -F as the short form of --body-file. gh api takes -F for a field.
    /\bgh\s+pr\s+(?:create|edit)\b.*?\s-F[=\s]+(["']?)([^\s"'=]+)\1(?=\s|$)/,
];
// gh api --input sends a whole JSON request, which the check can't read as a body.
const INLINE_BODY = [
    /(?:^|\s)(?:--body|-b)[=\s]/,
    /(?:-f|--raw-field)[=\s]+["']?body=/,
    /(?:-F|--field)[=\s]+["']?body=(?!@)/,
    /(?:^|\s)--input[=\s]/,
];
// A new PR always gets a body, also from --fill or an empty default, so it must name a body file.
// gh api sends fields as a POST, so pulls with a field and no number creates one.
const PR_CREATE = [
    /\bgh\s+pr\s+create\b/,
    /\bgh\s+api\b.*?\brepos\/[^/\s]+\/[^/\s]+\/pulls(?=["'\s]|$).*?\s(?:-[fF]|--field|--raw-field)[=\s]/,
];

// gh takes flags such as --repo o/r before the subcommand. Drop them so the patterns see "gh pr" or "gh api".
const GH_FLAGS = /\bgh(?:\s+--?[\w-]+(?:=\S*|\s+(?!-|pr\b|api\b)\S+)?)+\s+(?=(?:pr|api)\b)/g;

/** Where the PR body comes from: none (not a PR write, or an edit with no body), missing (a create with no body), inline, or a file path. */
function bodySource(raw) {
    const command = raw.replace(GH_FLAGS, "gh ");
    if (!PR_WRITE.some((pattern) => pattern.test(command))) return { kind: "none" };
    // An unchecked body anywhere in the command wins over a checked file.
    if (INLINE_BODY.some((pattern) => pattern.test(command))) return { kind: "inline" };
    for (const pattern of BODY_FILE) {
        const match = pattern.exec(command);
        if (match !== null) return { kind: "file", path: match[2] ?? "" };
    }
    return PR_CREATE.some((pattern) => pattern.test(command))
        ? { kind: "missing" }
        : { kind: "none" };
}

// A quoted string, an escaped character, a separator, or a run of other text.
const SHELL_TOKEN = /'[^']*'|"(?:\\[\s\S]|[^"\\])*"|\\[\s\S]|[\n;&|]|[^'"\\\n;&|]+|['"\\]/g;
const SEPARATOR = /^[\n;&|]$/;

/**
 * Splits a shell command at &&, ||, ;, |, & and newlines outside quotes.
 * Each command in a chain can write a different PR, so each one is checked on its own.
 */
function commands(command) {
    // A backslash before a newline continues the same command.
    const text = command.replace(/\\\r?\n/g, " ");
    const parts = [""];
    for (const [token] of text.matchAll(SHELL_TOKEN)) {
        if (SEPARATOR.test(token)) parts.push("");
        else parts[parts.length - 1] += token;
    }
    return parts;
}

// cd, pushd or popd at the start of a command, of a ( or { group, or of a quoted
// script such as bash -c 'cd sub && ...', and env -C or --chdir. The hook can't
// follow the move, so a relative body path after one could name a different file
// than the one it checks.
const CHANGES_DIR =
    /(?:^|[({'"])\s*(?:builtin\s+)?(?:cd|pushd|popd)(?=\s|$)|\benv\s(?:.*\s)?(?:-C|--chdir)/;

/** The sources of every PR body in `command`, one per command in the chain. */
function bodySources(command) {
    let moved = false;
    return commands(command).map((part) => {
        moved ||= CHANGES_DIR.test(part);
        const source = bodySource(part);
        return moved && source.kind === "file" && !isAbsolute(source.path)
            ? { kind: "moved", path: source.path }
            : source;
    });
}

/** The reason to refuse one body source, or null when it passes. */
function sourceProblem(source, cwd) {
    if (source.kind === "none") return null;
    if (source.kind === "inline" || source.kind === "missing")
        return "Write the PR body to a file first, then pass it with --body-file <file> or -F body=@<file>, so the body check can read it.";
    if (source.kind === "moved")
        return `The command changes directory before it reads ${source.path}, so the body check can't tell which file that is. Fix: give the body file as an absolute path.`;
    const path = isAbsolute(source.path) ? source.path : join(cwd, source.path);
    const run = spawnSync("node", [join(root, "scripts", "lint-prose.js"), "--pr-body", path], {
        cwd: root,
        encoding: "utf8",
    });
    return run.status === 0 ? null : `${run.stdout}${run.stderr}`.trim();
}

/** The reason to refuse `command`, or null when every PR body in it passes. */
function problem(command, cwd) {
    for (const source of bodySources(command)) {
        const reason = sourceProblem(source, cwd);
        if (reason !== null) return reason;
    }
    return null;
}

if (process.argv[2] === "--self-test") {
    const cases = [
        ["gh pr create --title x --body-file /tmp/b.md", "file:/tmp/b.md"],
        ["gh pr edit 4 --body-file=b.md", "file:b.md"],
        ["gh pr create --title x --body 'hi'", "inline"],
        ["gh pr create -t x -b hi", "inline"],
        ["gh api repos/o/r/pulls -f title=x -F body=@/tmp/b.md --jq .number", "file:/tmp/b.md"],
        ["gh api -X PATCH repos/o/r/pulls/41 -F body=@/tmp/b.md", "file:/tmp/b.md"],
        ["gh api repos/o/r/pulls -f title=x -f body='hi'", "inline"],
        ["gh api -X PATCH repos/o/r/pulls/41 -f title=x", "none"],
        ["gh api -X POST repos/o/r/pulls/41/comments/9/replies -f body=hi", "none"],
        ["gh api repos/o/r/issues/41/comments -f body=hi", "none"],
        ["gh api -X PUT repos/o/r/pulls/41/merge -f merge_method=squash", "none"],
        ["git commit -m 'gh pr create --body x'", "inline"],
        ["npm run ci", "none"],
        ["gh pr create --fill", "missing"],
        ["gh pr create --title x --fill-verbose", "missing"],
        ["gh api repos/o/r/pulls -f title=x -f head=b -f base=main", "missing"],
        ["gh api repos/o/r/pulls --jq '.[].number'", "none"],
        ["gh pr edit 41 -F bad-body.md", "file:bad-body.md"],
        ["gh pr create -t x -F /tmp/b.md", "file:/tmp/b.md"],
        ["gh api -X PATCH repos/o/r/pulls/41 --input payload.json", "inline"],
        ["gh api -X POST repos/o/r/pulls --input payload.json", "inline"],
        ["gh api -X PATCH repos/o/r/pulls/41 -F body=@a.md --input p.json", "inline"],
        ["gh pr edit 41 --body-file a.md --body x", "inline"],
        ["gh pr edit 41 \\\n  --body 'x'", "inline"],
        ['gh pr edit 41 --title "dates & times" --body "x"', "inline"],
        ["gh pr edit 41 --title 'a; b' --body-file a.md", "file:a.md"],
        ["gh --repo o/r pr edit 41 --body x", "inline"],
        ["gh -R o/r pr create --fill", "missing"],
        ["gh --repo=o/r pr edit 41 --body-file a.md", "file:a.md"],
        ["gh pr edit 40 --body-file a.md && gh pr edit 41 --body-file b.md", "file:a.md,file:b.md"],
        ["gh pr edit 40 --body-file a.md; gh pr edit 41 --body x", "file:a.md,inline"],
        ["cd sub && gh pr edit 41 --body-file body.md", "moved:body.md"],
        ["cd sub && gh pr edit 41 --body-file /tmp/b.md", "file:/tmp/b.md"],
        [
            "gh pr edit 40 --body-file a.md && cd sub && gh pr edit 41 -F b.md",
            "file:a.md,moved:b.md",
        ],
        ["(cd sub; gh api -X PATCH repos/o/r/pulls/41 -F body=@b.md --jq .number)", "moved:b.md"],
        ["pushd sub && gh pr create --body-file=b.md", "moved:b.md"],
        ["bash -c 'cd sub && gh pr edit 41 --body-file b.md'", "moved:b.md"],
        ["{ cd sub; gh pr edit 41 --body-file b.md; }", "moved:b.md"],
        ["env -C sub gh pr edit 41 --body-file b.md", "moved:b.md"],
        ["env --chdir=sub gh pr edit 41 --body-file b.md", "moved:b.md"],
        ["gh pr edit 41 --body-file cd.md", "file:cd.md"],
        ["npm run cd-thing && gh pr edit 41 --body-file b.md", "file:b.md"],
    ];
    const label = (s) => ("path" in s ? `${s.kind}:${s.path}` : s.kind);
    const labels = (command) =>
        bodySources(command)
            .filter((s) => s.kind !== "none")
            .map(label)
            .join(",") || "none";
    selfTest("check-pr-body", cases, labels);
}

denyBash((command, input) => problem(command, String(input.cwd ?? root)));
