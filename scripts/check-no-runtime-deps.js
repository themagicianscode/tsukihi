// Fails when package.json lists any runtime dependency, or a dev dependency
// without an exact version. Tsukihi promises zero runtime dependencies, and
// exact dev versions keep every checkout on the same tools.
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const fields = [
    "dependencies",
    "peerDependencies",
    "optionalDependencies",
    "bundleDependencies",
    "bundledDependencies",
];
const found = fields.flatMap((field) =>
    Object.keys(pkg[field] ?? {}).map((name) => `${field}: ${name}`),
);

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const ranged = Object.entries(pkg.devDependencies ?? {})
    .filter(([, version]) => !EXACT.test(version))
    .map(([name, version]) => `${name}@${version}`);

if (found.length > 0) {
    console.error(`Runtime dependencies are not allowed:\n  ${found.join("\n  ")}`);
    process.exit(1);
}
if (ranged.length > 0) {
    console.error(
        `Dev dependencies need exact versions:\n  ${ranged.join("\n  ")}\n` +
            "Fix: npm install --save-dev --save-exact <name>@<version> (.npmrc sets save-exact).",
    );
    process.exit(1);
}
console.log("No runtime dependencies; dev dependencies are exact.");
