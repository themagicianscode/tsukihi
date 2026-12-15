// Sample lines for each rule in lint-rules.js. scripts/lint.js checks them
// before it lints the repo: every `bad` line must be flagged and every `good`
// line must pass. Add a sample whenever a rule misses a case or flags a
// false positive.
export const SAMPLES = {
    "no-date-string-parsing": {
        bad: ["Date.parse(text);", 'new Date("2026-12-24");', "new Date(`${y}-01-01`);"],
        good: ["new Date(0);", "parseDate(text);"],
    },
    "no-local-time-getters": {
        bad: [
            "d.getHours();",
            "d.setFullYear(2026);",
            "d.getTimezoneOffset();",
            "d.getYear();",
            "d.toLocaleDateString(locale);",
            "d.toTimeString();",
        ],
        good: ["d.getUTCHours();", "d.setUTCFullYear(2026);", "new Intl.DateTimeFormat(l, o);"],
    },
    "no-clock-in-core": {
        bad: ["Date.now();", "new Date();", "new Date;", "Date();", "performance.now();"],
        good: [
            "new Date(ms);",
            "// Date.now() is passed in",
            "toDate();",
            "parseDate();",
            "`${on ? 'Date.now()' : 'x'}`;",
        ],
    },
    "no-randomness-in-core": {
        bad: ["Math.random();", "crypto.randomUUID();"],
        good: ["Math.floor(x);", "const cryptic = 1;"],
    },
    "no-html-injection": {
        bad: ["el.innerHTML = text;", "el.insertAdjacentHTML(at, s);", "document.write(s);"],
        good: ["el.textContent = text;", "// never use innerHTML"],
    },
    "no-any": {
        bad: [
            "let x: any;",
            "f<any>();",
            "const xs: any[] = [];",
            "type T = string | any;",
            "const c: Record<string, any> = {};",
            "type P = [string, any];",
            "type I = A & any;",
            "type A = any;",
            "type F = () => any;",
            "type E<T extends any> = T;",
            "type K = keyof any;",
        ],
        good: ["let x: unknown;", "const anyDay = 1;", 'const s = "any";'],
    },
    "no-casts": {
        bad: [
            "x as Instant;",
            "x as { a: 1 };",
            "x as (A | B);",
            "x as [A];",
            "export const x = y as Instant;",
            "export default y as T;",
            "import.meta.url as Url;",
            'key as "start" | "end";',
            "const i = <Instant>ms;",
            "`it's ${value as Instant} - don't`;",
        ],
        good: [
            "const xs = [1] as const;",
            "// cast as needed",
            "import { a as b }",
            'import type { A as B } from "./x.ts";',
            "export { a as b };",
            'export * as ns from "./x.ts";',
            'import {\n    formatRange as fmtRange,\n} from "./format.ts";',
            "const m = new Map<string, Instant>();",
            "useState<Instant>(x);",
            "const pick = <T>(xs: T[]): T => xs[0];",
            "`${on ? 'x as Instant' : ''}`;",
            "type Mapper = <T>(x: T) => T;",
            "type H<T> = { [K in keyof T as `on${string & K}`]: () => void };",
            'import koyomi, { formatRange as fmtRange } from "./format.ts";',
        ],
    },
    "core-is-standalone": {
        bad: ['import { x } from "../component/view.ts";'],
        good: ['import { x } from "./date.ts";'],
    },
    "colours-via-tokens": {
        bad: [
            "color: red;",
            "background: #fff;",
            "border: 1px solid navy;",
            "fill: oklch(0.5 0.1 200);",
            "color: transparent;",
            "`:host { color: red; }`",
        ],
        good: [
            "`/* fallback: white on accent */ color: var(--koyomi-color-fg);`",
            '`content: "red";`',
            "color: var(--koyomi-color-text);",
            "fill: currentColor;",
            "this.#red = 1;",
            "// #123 in a comment",
            "grid-area: red-zone;",
        ],
    },
    "no-weakened-tests": {
        bad: [
            "it.only(name, fn);",
            'describe.skip("x", fn);',
            "it.concurrent.skip(name, fn);",
            "suite.todo(name);",
            "test.skipIf(cond)(name, fn);",
            "ctx.skip();",
            "process.exit(0);",
        ],
        good: ["it(name, fn);", "describe.each(rows)(name, fn);", "const skipped = 1;"],
    },
    "no-todo-comments": {
        bad: [
            "// TODO fix this",
            "/* FIXME later */",
            "x(); // HACK",
            " * TODO handle the DST gap",
        ],
        good: [
            "// Doc for todoList",
            'const label = "TODO";',
            "a * b; // XXL size",
            "const url = 'https://example.com/TODO';",
        ],
    },
    "no-temporal": {
        bad: ["const now = Temporal.Now.instant();", "type T = Temporal.Instant;"],
        good: [
            "// Same as Temporal's default.",
            'const name = "Temporal";',
            "const temporalLike = 1;",
        ],
    },
    "no-package-imports": {
        bad: [
            'import ICAL from "ical.js";',
            "import { Temporal } from 'temporal-polyfill';",
            'export { x } from "left-pad";',
            '} from "node:fs";',
            'import "polyfill";',
            'const m = await import("left-pad");',
        ],
        good: [
            'import { toInstant } from "./zone.ts";',
            'export { parseDate } from "../core/date.ts";',
            'import type { ISODate } from "./brand.ts";',
            "// Data comes from 'Paper'.",
            'const m = await import("./lazy.ts");',
            '// Tests use import("ical.js") and from "temporal-polyfill".',
            'const help = "write import(\\"x\\") or from \\"y\\"";',
            'const chars = Array.from("abc");',
        ],
    },
};
