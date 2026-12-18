// Fails when ci.yml's Playwright Docker image is not the playwright version
// in package-lock.json. The image's browsers belong to one version, and a
// newer playwright would look for browsers the image doesn't have.
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const lock = JSON.parse(read("package-lock.json"));
const wanted = lock.packages["node_modules/playwright"]?.version;
const image = read(".github/workflows/ci.yml").match(
    /mcr\.microsoft\.com\/playwright:v([^\s-]+)/,
)?.[1];

if (!wanted || !image) {
    console.error("Can't find the playwright version in package-lock.json or the image in ci.yml.");
    process.exit(1);
}
if (image !== wanted) {
    console.error(
        `ci.yml runs Playwright image v${image}, but package-lock.json has playwright ${wanted}.\n` +
            `Fix: set the image in .github/workflows/ci.yml to mcr.microsoft.com/playwright:v${wanted}-noble.`,
    );
    process.exit(1);
}
console.log(`Playwright image matches playwright ${wanted}.`);
