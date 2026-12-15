// Fails when package.json lists any runtime dependency.
// Koyomi promises zero runtime dependencies; this keeps the promise checkable.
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

if (found.length > 0) {
    console.error(`Runtime dependencies are not allowed:\n  ${found.join("\n  ")}`);
    process.exit(1);
}
console.log("No runtime dependencies.");
