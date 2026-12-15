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
        bad: ["d.getHours();", "d.setFullYear(2026);", "d.getTimezoneOffset();"],
        good: ["d.getUTCHours();", "d.setUTCFullYear(2026);"],
    },
    "no-clock-in-core": {
        bad: ["Date.now();", "new Date();", "performance.now();"],
        good: ["new Date(ms);", "// Date.now() is passed in"],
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
        bad: ["let x: any;", "f<any>();", "const xs: any[] = [];", "type T = string | any;"],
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
        ],
        good: [
            "const xs = [1] as const;",
            "// cast as needed",
            "import { a as b }",
            'import type { A as B } from "./x.ts";',
            "export { a as b };",
            'export * as ns from "./x.ts";',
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
        ],
        good: [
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
        bad: ["// TODO fix this", "/* FIXME later */", "x(); // HACK"],
        good: ["// Doc for todoList", 'const label = "TODO";'],
    },
};
