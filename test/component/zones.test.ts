import { describe, expect, it } from "vitest";
import { zoneMatches } from "../../src/component/zones.ts";
import { tz as zone } from "../core/helpers.ts";

const warsaw = zone("Europe/Warsaw");

describe("zone search", () => {
    it("ignores case, accents and underscores, and needs every word", () => {
        expect(zoneMatches("SÃO paulo", warsaw)).toEqual([zone("America/Sao_Paulo")]);
        expect(zoneMatches("america new", warsaw)).toContain(zone("America/New_York"));
        expect(zoneMatches("america new", warsaw)).not.toContain(zone("Europe/London"));
    });

    it("lists cities that start with the text first, and leaves out the zone in use", () => {
        const found = zoneMatches("lo", warsaw);
        const firsts = found.slice(0, 3);
        expect(firsts).toEqual([
            zone("Africa/Lome"),
            zone("America/Los_Angeles"),
            zone("America/Louisville"),
        ]);
        expect(found).toContain(zone("America/Blanc-Sablon"));
        expect(found.indexOf(zone("Europe/London"))).toBeLessThan(
            found.indexOf(zone("America/Blanc-Sablon")),
        );
        expect(zoneMatches("warsaw", warsaw)).toEqual([]);
    });

    it("lists every zone for an empty search", () => {
        expect(zoneMatches("  ", warsaw).length).toBeGreaterThan(300);
    });
});
