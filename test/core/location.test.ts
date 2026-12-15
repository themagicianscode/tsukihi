import { describe, expect, it } from "vitest";
import { coordinatesOf, locationText } from "../../src/core/index.ts";

describe("coordinates", () => {
    it("accepts the edges of the valid range", () => {
        expect(coordinatesOf({ lat: 90, lon: 180 })).toEqual({ lat: 90, lon: 180 });
        expect(coordinatesOf({ lat: -90, lon: -180 })).toEqual({ lat: -90, lon: -180 });
    });

    it.each([
        { lat: 90.000001, lon: 0 },
        { lat: -90.000001, lon: 0 },
        { lat: 0, lon: 180.000001 },
        { lat: 0, lon: -180.000001 },
    ])("rejects $lat, $lon as out of range", (location) => {
        expect(coordinatesOf(location)).toBeNull();
    });

    it.each([
        { lat: 52.2 },
        { lon: 21 },
        { lat: Number.NaN, lon: 21 },
        { lat: 52.2, lon: Number.NaN },
        { lat: Number.POSITIVE_INFINITY, lon: 21 },
        { lat: 52.2, lon: Number.NEGATIVE_INFINITY },
    ])("needs both coordinates, finite: %o", (location) => {
        expect(coordinatesOf(location)).toBeNull();
    });

    it("rounds to 6 decimals", () => {
        expect(coordinatesOf({ lat: 52.2296756, lon: 21.0122287 })).toEqual({
            lat: 52.229676,
            lon: 21.012229,
        });
    });
});

describe("location text", () => {
    it("joins the trimmed parts that are not empty", () => {
        expect(locationText({ name: " Rynek ", address: "Kraków" })).toBe("Rynek, Kraków");
        expect(locationText({ name: "  ", address: "Kraków" })).toBe("Kraków");
        expect(locationText({ name: "Rynek" })).toBe("Rynek");
        expect(locationText({})).toBeNull();
    });
});
