// Applies the rules in lint-rules.js to src/ and test/. Plain text matching,
// after comments and string contents are blanked, so no lint tool (and no
// TypeScript 7 support gap) is needed.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { RULES } from "./lint-rules.js";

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

/** Blanks comments and the insides of string literals, keeping line numbers. */
function codeOnly(text) {
    return text.replace(
        /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
        (m) => {
            if (m.startsWith("/")) return m.replace(/[^\n]/g, " ");
            return m[0] + m.slice(1, -1).replace(/[^\n]/g, " ") + m[0];
        },
    );
}

// Every module lives in an area; tests mirror the areas. The core may not
// import the component (core-is-standalone); the component may use the core.
const AREAS = ["core", "component"];
const AREA_FOLDERS = new RegExp(String.raw`^(?:src|test)/(?:${AREAS.join("|")})/`);

const problems = [];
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
                    `${rel}:${i + 1}  ${rule.id}  ${rule.why}\n    ${text.split("\n")[i]?.trim()}`,
                );
        });
    }
}

if (problems.length > 0) {
    console.error(`${problems.length} lint problem(s):\n${problems.join("\n")}`);
    process.exit(1);
}
console.log(`Lint: ${RULES.length + 1} rules, no problems.`);
