// Where the test runs in `npm run ci` leave their JSON reports, so
// test-count.js counts the tests from those runs and doesn't run them again.
// The browser path is also in package.json (the test:browser script).
import { fileURLToPath } from "node:url";

/** @param {"node" | "browser"} project */
export function reportPath(project) {
    return fileURLToPath(
        new URL(`../node_modules/.cache/tsukihi-tests/${project}.json`, import.meta.url),
    );
}
