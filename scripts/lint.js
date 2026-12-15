// Koyomi's lint rules: one rule per mistake we never want to see twice.
// Plain text matching on src/, after comments and string contents are blanked,
// so no lint tool (and no TypeScript 7 support gap) is needed.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// The CSS named colours (CSS Color 4) and transparent. currentColor stays allowed.
const NAMED_COLOURS = [
    "aliceblue",
    "antiquewhite",
    "aqua",
    "aquamarine",
    "azure",
    "beige",
    "bisque",
    "black",
    "blanchedalmond",
    "blue",
    "blueviolet",
    "brown",
    "burlywood",
    "cadetblue",
    "chartreuse",
    "chocolate",
    "coral",
    "cornflowerblue",
    "cornsilk",
    "crimson",
    "cyan",
    "darkblue",
    "darkcyan",
    "darkgoldenrod",
    "darkgray",
    "darkgreen",
    "darkgrey",
    "darkkhaki",
    "darkmagenta",
    "darkolivegreen",
    "darkorange",
    "darkorchid",
    "darkred",
    "darksalmon",
    "darkseagreen",
    "darkslateblue",
    "darkslategray",
    "darkslategrey",
    "darkturquoise",
    "darkviolet",
    "deeppink",
    "deepskyblue",
    "dimgray",
    "dimgrey",
    "dodgerblue",
    "firebrick",
    "floralwhite",
    "forestgreen",
    "fuchsia",
    "gainsboro",
    "ghostwhite",
    "gold",
    "goldenrod",
    "gray",
    "green",
    "greenyellow",
    "grey",
    "honeydew",
    "hotpink",
    "indianred",
    "indigo",
    "ivory",
    "khaki",
    "lavender",
    "lavenderblush",
    "lawngreen",
    "lemonchiffon",
    "lightblue",
    "lightcoral",
    "lightcyan",
    "lightgoldenrodyellow",
    "lightgray",
    "lightgreen",
    "lightgrey",
    "lightpink",
    "lightsalmon",
    "lightseagreen",
    "lightskyblue",
    "lightslategray",
    "lightslategrey",
    "lightsteelblue",
    "lightyellow",
    "lime",
    "limegreen",
    "linen",
    "magenta",
    "maroon",
    "mediumaquamarine",
    "mediumblue",
    "mediumorchid",
    "mediumpurple",
    "mediumseagreen",
    "mediumslateblue",
    "mediumspringgreen",
    "mediumturquoise",
    "mediumvioletred",
    "midnightblue",
    "mintcream",
    "mistyrose",
    "moccasin",
    "navajowhite",
    "navy",
    "oldlace",
    "olive",
    "olivedrab",
    "orange",
    "orangered",
    "orchid",
    "palegoldenrod",
    "palegreen",
    "paleturquoise",
    "palevioletred",
    "papayawhip",
    "peachpuff",
    "peru",
    "pink",
    "plum",
    "powderblue",
    "purple",
    "rebeccapurple",
    "red",
    "rosybrown",
    "royalblue",
    "saddlebrown",
    "salmon",
    "sandybrown",
    "seagreen",
    "seashell",
    "sienna",
    "silver",
    "skyblue",
    "slateblue",
    "slategray",
    "slategrey",
    "snow",
    "springgreen",
    "steelblue",
    "tan",
    "teal",
    "thistle",
    "tomato",
    "turquoise",
    "violet",
    "wheat",
    "white",
    "whitesmoke",
    "yellow",
    "yellowgreen",
    "transparent",
].join("|");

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
        pattern: new RegExp(
            String.raw`\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|:\s*(?:[^;{}\n]*[\s(,])?(?:#[0-9a-fA-F]{3,8}|${NAMED_COLOURS})\b(?![\w-])`,
        ),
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
