// Fails when the gzipped build grows past its budget. "No dependencies" is a
// promise about weight; this keeps it measurable.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

/**
 * Budgets in bytes, gzipped, of the unminified tsc output (JSDoc included,
 * Stryker markers left out).
 * Raise them on purpose in a reviewed change, never silently.
 */
const BUDGETS = {
    // Built-in Temporal took the core from 11.9 to 10.7 KB, and typed-input
    // parsing for every Intl locale to 13.6 KB (2026-12-16). The rest covers
    // wiring typed input into the picker, the last core piece.
    core: 18_000,
    // The <koyomi-picker> element with its CSS and the design tokens: 14.5 KB
    // at its first build, 16.6 KB after two Codex review rounds, 20.5 KB with
    // the opt-in zone selector and the phone range summary (2026-12-16).
    component: 21_000,
};

const dist = fileURLToPath(new URL("../dist/", import.meta.url));

function* jsFiles(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) yield* jsFiles(path);
        else if (entry.name.endsWith(".js")) yield path;
    }
}

let failed = false;
for (const [part, budget] of Object.entries(BUDGETS)) {
    // Concatenate the part's modules, minus source map comments, and gzip them together.
    const source = [...jsFiles(join(dist, part))]
        .sort()
        .map((f) =>
            readFileSync(f, "utf8")
                .replace(/\/\/# sourceMappingURL=.*$/m, "")
                // Stryker markers are notes for the mutation tool, which any bundler strips.
                .replace(/^\s*\/\/ Stryker disable.*\n/gm, ""),
        )
        .join("\n");
    const size = gzipSync(source, { level: 9 }).length;
    const ok = size <= budget;
    failed ||= !ok;
    console.log(
        `${ok ? "ok  " : "OVER"} ${part.padEnd(10)} ${size} B gzipped (budget ${budget} B)`,
    );
}
if (failed) process.exit(1);
