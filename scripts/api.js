// Snapshot of the public API: the .d.ts files tsc writes to dist/. A change
// to any exported name, type or doc comment shows up in the PR diff.
//   npm run api          write test/fixtures/api/<area>.api.txt (after build)
//   npm run api:check    fail if the snapshot is out of date (CI)
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const AREAS = ["core", "component"];
const check = process.argv[2] === "--check";
const url = (path) => new URL(`../${path}`, import.meta.url);

/** All declaration files of an area, in a fixed order, with their names as headers. */
function snapshot(area) {
    const names = readdirSync(url(`dist/${area}/`))
        .filter((name) => name.endsWith(".d.ts"))
        // dist/ is never cleaned, so skip output left from a deleted module.
        .filter((name) => existsSync(url(`src/${area}/${name.replace(/\.d\.ts$/, ".ts")}`)))
        .sort();
    const parts = names.map((name) => {
        const text = readFileSync(url(`dist/${area}/${name}`), "utf8").trimEnd();
        return `// ${area}/${name}\n${text}\n`;
    });
    return parts.join("\n");
}

const stale = [];
for (const area of AREAS) {
    const target = url(`test/fixtures/api/${area}.api.txt`);
    const next = snapshot(area);
    let current = "";
    try {
        current = readFileSync(target, "utf8");
    } catch {
        // No snapshot yet: --check reports it as stale.
    }
    if (current === next) continue;
    if (check) stale.push(fileURLToPath(target));
    else writeFileSync(target, next);
}
if (stale.length > 0) {
    console.error(
        `The public API changed:\n  ${stale.join("\n  ")}\nRun npm run build && npm run api, and say why in the PR.`,
    );
    process.exit(1);
}
console.log(check ? "API snapshot is up to date." : "API snapshot written.");
