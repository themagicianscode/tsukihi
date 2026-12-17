import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Engines for the browser tests. Both by default; TSUKIHI_BROWSERS=chromium
// where WebKit isn't installed (some containers ship only Chromium).
const engines = (process.env["TSUKIHI_BROWSERS"] ?? "chromium,webkit")
    .split(",")
    .map((name) => name.trim())
    .filter((name): name is "chromium" | "webkit" => name === "chromium" || name === "webkit");

const guards = {
    // Vitest allows .only unless CI is set, and the gate runs locally: a stray
    // .only would quietly run a fraction of the suite.
    allowOnly: false,
    // A test that asserts nothing proves nothing.
    expect: { requireAssertions: true },
};

export default defineConfig({
    test: {
        ...guards,
        projects: [
            {
                test: {
                    ...guards,
                    name: "node",
                    include: ["test/**/*.test.ts"],
                    exclude: ["test/**/*.browser.test.ts"],
                },
            },
            {
                test: {
                    ...guards,
                    name: "browser",
                    include: ["test/**/*.browser.test.ts"],
                    browser: {
                        enabled: true,
                        headless: true,
                        provider: playwright(),
                        instances: engines.map((browser) => ({ browser })),
                    },
                },
            },
        ],
    },
});
