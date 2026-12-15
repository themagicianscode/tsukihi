import { describe, expect, it } from "vitest";
import { directionsLinks, mapLinks } from "../../src/core/index.ts";

const applePlace = "https://maps.apple.com/place";

describe("map link text", () => {
    it("trims the name and the address", () => {
        expect(mapLinks({ lat: 50, lon: 20, name: " Rynek " })?.apple).toBe(
            `${applePlace}?coordinate=50%2C20&name=Rynek`,
        );
        expect(mapLinks({ address: " Kraków " })?.apple).toBe(`${applePlace}?address=Krak%C3%B3w`);
    });

    it("leaves out a blank name, and searches by name when the address is blank", () => {
        expect(mapLinks({ name: "  ", address: "Kraków" })?.apple).toBe(
            `${applePlace}?address=Krak%C3%B3w`,
        );
        expect(mapLinks({ name: "Rynek", address: "  " })?.apple).toBe(
            "https://maps.apple.com/search?query=Rynek",
        );
    });

    it("turns control characters into spaces and trims them", () => {
        expect(mapLinks({ name: "Rynek\u0007Główny\u0007" })?.google).toBe(
            "https://www.google.com/maps/search/?api=1&query=Rynek%20G%C5%82%C3%B3wny",
        );
        expect(mapLinks({ name: "A\u0085B\u007fC" })?.google).toBe(
            "https://www.google.com/maps/search/?api=1&query=A%20B%20C",
        );
    });
});

describe("directions", () => {
    it("falls back to the text, and gives nothing for an empty place", () => {
        expect(directionsLinks({ name: "Rynek" })?.apple).toBe(
            "https://maps.apple.com/directions?destination=Rynek",
        );
        expect(directionsLinks({})).toBeNull();
        expect(directionsLinks({ lat: 91, lon: 0 })).toBeNull();
    });
});
