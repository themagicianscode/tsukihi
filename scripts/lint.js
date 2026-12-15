// Koyomi's lint rules: one rule per mistake we never want to see twice.
// Plain text matching on src/, after comments and string contents are blanked,
// so no lint tool (and no TypeScript 7 support gap) is needed.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

/** @type {{ id: string, where: "src" | "core" | "component", pattern: RegExp, why: string, allow?: string[], raw?: boolean }[]} */
const RULES = [
    {
        id: "no-date-string-parsing",
        where: "src",
        pattern: /\bDate\.parse\s*\(|\bnew Date\s*\(\s*["'`]/,
        raw: true,
        why: "Browsers parse non-ISO date strings differently (MDN: Date.parse). Use parseDate or numbers.",
    },
    {
        id: "no-local-time-getters",
        where: "core",
        pattern:
            /\.(?:get|set)(?:FullYear|Month|Date|Day|Hours|Minutes|Seconds|Milliseconds|TimezoneOffset)\s*\(/,
        why: "Local getters read the device's zone, not the event's. Use the UTC variants or zone.ts.",
    },
    {
        id: "no-clock-in-core",
        where: "core",
        pattern: /\bDate\.now\s*\(|\bnew Date\s*\(\s*\)|\bperformance\.now\s*\(/,
        why: "The core is deterministic: take the current instant as an argument.",
    },
    {
        id: "no-randomness-in-core",
        where: "core",
        pattern: /\bMath\.random\s*\(|\bcrypto\./,
        why: "The core is deterministic: same input, same output.",
    },
    {
        id: "no-html-injection",
        where: "src",
        pattern: /\.(?:innerHTML|outerHTML)\b|\binsertAdjacentHTML\s*\(|\bdocument\.write\s*\(/,
        why: "Event text must never become markup. Use textContent or DOM nodes.",
    },
    {
        id: "no-any",
        where: "src",
        pattern: /(?::|<|\bas|\|)\s*any\b|\bany\[\]/,
        why: "any switches the type checker off. Use unknown and narrow it.",
    },
    {
        id: "no-casts",
        where: "src",
        pattern: /\bas\s+(?!const\b)[\w{([]/,
        allow: ["src/core/brand.ts"],
        why: "Unchecked casts live only in src/core/brand.ts, where they can be reviewed together.",
    },
    {
        id: "core-is-standalone",
        where: "core",
        pattern: /\bfrom\s+["'][^"']*\/component\//,
        raw: true,
        why: "The core must not depend on the component (it runs without a DOM).",
    },
    {
        id: "colours-via-tokens",
        where: "component",
        // Colour functions anywhere, and hex or named colours as CSS values (after a colon).
        // Comments and quoted strings are blanked first; CSS in template literals stays.
        pattern:
            /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|:\s*(?:[^;{}\n]*[\s(,])?(?:#[0-9a-fA-F]{3,8}|white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|silver|transparent)\b(?![\w-])/,
        allow: ["src/component/tokens.ts"],
        why: "Colours come from Paper through tokens.ts. Use var(--koyomi-color-*).",
    },
    {
        id: "no-todo-comments",
        where: "src",
        pattern: /\/\/.*\b(?:TODO|FIXME|HACK|XXX)\b|\/\*[\s\S]*?\b(?:TODO|FIXME|HACK|XXX)\b/,
        raw: true,
        why: "Turn it into an issue, a test or a clearer name; temporary comments go stale.",
    },
];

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
for (const file of walk(join(root, "src"))) {
    const rel = relative(root, file);
    const text = readFileSync(file, "utf8");
    const code = codeOnly(text);
    for (const rule of RULES) {
        if (rule.where !== "src" && !rel.startsWith(`src/${rule.where}/`)) continue;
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
