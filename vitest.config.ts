import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        include: ["test/**/*.test.ts"],
        // Vitest allows .only unless CI is set, and the gate runs locally: a stray
        // .only would quietly run a fraction of the suite.
        allowOnly: false,
        // A test that asserts nothing proves nothing.
        expect: { requireAssertions: true },
    },
});
