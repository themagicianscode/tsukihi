// Fails when the gzipped build grows past its budget. "No dependencies" is a
// promise about weight; this keeps it measurable.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

/**
 * Budgets in bytes, gzipped, of the unminified tsc output. The core's .js
 * has no comments (its docs ship in .d.ts). The component's keeps them,
 * minus Stryker markers.
 * Raise them on purpose in a reviewed change, never silently.
 */
const BUDGETS = {
    // 11.6 KB once the build dropped comments from the core's .js, with
    // repeating .ics events in (2026-12-17). Before that, 17.7 KB with them.
    core: 12_500,
    // The <tsukihi-picker> element with its CSS and the design tokens: 14.5 KB
    // at its first build, 16.6 KB after two Codex review rounds, 20.5 KB with
    // the opt-in zone selector and the phone range summary (2026-12-16),
    // 24.6 KB with the month and year wheel (owner approved 25.5 KB, 2026-12-19).
    component: 25_500,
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
