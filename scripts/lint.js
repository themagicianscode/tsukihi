// Applies the rules in lint-rules.js to src/ and test/. Plain text matching,
// after comments and string contents are blanked, so no lint tool (and no
// TypeScript 7 support gap) is needed.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { RULES } from "./lint-rules.js";
import { SAMPLES } from "./lint-samples.js";

const root = fileURLToPath(new URL("..", import.meta.url));

/** The folder a rule's `where` covers: "src", "test", or an area of src. */
function ruleFolder(where) {
    return where === "src" || where === "test" ? `${where}/` : `src/${where}/`;
}

function* walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) yield* walk(path);
        else if (entry.name.endsWith(".ts")) yield path;
    }
}

const blank = (s) => s.replace(/[^\n]/g, " ");
const blankQuoted = (s) =>
    s.replace(/"[^"\n]*"|'[^'\n]*'/g, (q) => q[0] + blank(q.slice(1, -1)) + q[0]);

/** A template literal with its text kept, its `${}` strings blanked and stray quotes removed. */
function templateCode(template) {
    return template.replace(/\$\{[^}]*\}|\/\*[\s\S]*?\*\/|"[^"\n]*"|'/g, (part) => {
        if (part.startsWith("${")) return `\${${blankQuoted(part.slice(2, -1))}}`;
        return part === "'" ? " " : blank(part);
    });
}

// Text right before a module specifier: `from "x"`, `import "x"`, `import("x")`.
const MODULE_SPECIFIER_BEFORE = /(?<![.\w$])(?:from|import)\s*\(?\s*$/;

/**
 * Blanks comments, the insides of string literals (except module specifiers) and import or export name
 * lists (where `a as b` is a rename, not a cast), keeping line numbers.
 * Template literals keep their text, so CSS in them stays checkable, but lose
 * their comments, double-quoted text and apostrophes, so an apostrophe can't
 * open a fake string. Known limit: a backtick inside a regex literal opens a
 * template here.
 */
function codeOnly(text) {
    return text.replace(
        /`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b(?:import|export)\s+(?:type\s+)?(?:\w+\s*,\s*)?\{[^}]*\}/g,
        (m, offset, whole) => {
            if (m.startsWith("`")) return templateCode(m);
            if (m.startsWith("/")) return blank(m);
            if (MODULE_SPECIFIER_BEFORE.test(whole.slice(Math.max(0, offset - 20), offset)))
                return m;
            if (m.startsWith('"') || m.startsWith("'")) return m[0] + blank(m.slice(1, -1)) + m[0];
            return m.replace(/\{[^}]*\}/, (list) => `{${blank(list.slice(1, -1))}}`);
        },
    );
}

// Every module lives in an area; tests mirror the areas. The core may not
// import the component (core-is-standalone); the component may use the core.
const AREAS = ["core", "component"];
const AREA_FOLDERS = new RegExp(String.raw`^(?:src|test)/(?:${AREAS.join("|")})/`);

/** True if `rule` flags `line`, read the way the repo's files are read. */
function flags(rule, line) {
    return rule.pattern.test(rule.raw ? line : codeOnly(line));
}

/** Problems with a rule's fix: none given, or a src/ path in it that doesn't exist. */
function fixProblems(rule) {
    if (!(typeof rule.fix === "string" && rule.fix.trim().length > 0))
        return [`${rule.id}: needs a fix that names what to use instead`];
    const paths = rule.fix.match(/\bsrc\/[\w./-]*\w\/?/g) ?? [];
    return paths
        .filter((path) => !existsSync(join(root, path)))
        .map((path) => `${rule.id}: fix names ${path}, which doesn't exist`);
}

/** Problems with the rules' samples: a missed bad sample or a flagged good one. */
function selfTest() {
    const found = [];
    for (const rule of RULES) {
        const samples = SAMPLES[rule.id];
        if (!samples) {
            found.push(`${rule.id}: no samples in scripts/lint-samples.js`);
            continue;
        }
        if (!(samples.bad?.length > 0 && samples.good?.length > 0)) {
            found.push(`${rule.id}: samples need a non-empty bad list and good list`);
            continue;
        }
        for (const line of samples.bad.filter((l) => !flags(rule, l))) {
            found.push(`${rule.id} misses bad sample: ${line}`);
        }
        for (const line of samples.good.filter((l) => flags(rule, l))) {
            found.push(`${rule.id} flags good sample: ${line}`);
        }
    }
    const unknown = Object.keys(SAMPLES).filter((id) => !RULES.some((r) => r.id === id));
    return [...found, ...unknown.map((id) => `samples for unknown rule: ${id}`)];
}

const problems = [
    ...RULES.flatMap(fixProblems).map((p) => `scripts/lint-rules.js  self-test  ${p}`),
    ...selfTest().map((p) => `scripts/lint-samples.js  self-test  ${p}`),
];
for (const dir of ["src", "test"]) {
    for (const file of walk(join(root, dir))) {
        const rel = relative(root, file);
        if (!AREA_FOLDERS.test(rel)) {
            problems.push(
                `${rel}  known-areas  Put modules in ${dir}/<area>/ with area one of: ${AREAS.join(", ")}.`,
            );
        }
    }
}
for (const file of [...walk(join(root, "src")), ...walk(join(root, "test"))]) {
    const rel = relative(root, file);
    const text = readFileSync(file, "utf8");
    const code = codeOnly(text);
    for (const rule of RULES) {
        if (!rel.startsWith(ruleFolder(rule.where))) continue;
        if (rule.allow?.includes(rel)) continue;
        const lines = (rule.raw ? text : code).split("\n");
        lines.forEach((line, i) => {
            if (rule.pattern.test(line))
                problems.push(
                    `${rel}:${i + 1}  ${rule.id}  ${rule.why}\n    Fix: ${rule.fix}\n    ${text.split("\n")[i]?.trim()}`,
                );
        });
    }
}

if (problems.length > 0) {
    console.error(`${problems.length} lint problem(s):\n${problems.join("\n")}`);
    process.exit(1);
}
console.log(`Lint: ${RULES.length + 1} rules (samples pass), no problems.`);
