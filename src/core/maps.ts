import { coordinatesOf, locationText, type Location } from "./location.ts";

/** Links that open a place in Apple Maps and Google Maps. */
export interface MapLinks {
    readonly apple: string;
    readonly google: string;
}

/**
 * Links that show the place. Coordinates win over text when both are given.
 * Returns `null` when the location has neither valid coordinates nor any text.
 *
 * Apple: unified Maps URLs (iOS 18.4 / macOS 15.4 and later; other devices get the Maps website).
 * Google: Maps URLs with `api=1`.
 */
export function mapLinks(location: Location): MapLinks | null {
    const coords = coordinatesOf(location);
    const text = locationText(location);
    const name = location.name?.trim();

    if (coords !== null) {
        const ll = `${coords.lat},${coords.lon}`;
        const apple = url("https://maps.apple.com/place", [
            ["coordinate", ll],
            ["name", name !== undefined && name.length > 0 ? name : undefined],
        ]);
        return {
            apple,
            google: url("https://www.google.com/maps/search/", [
                ["api", "1"],
                ["query", ll],
            ]),
        };
    }
    if (text === null) return null;
    const address = location.address?.trim();
    const apple =
        address !== undefined && address.length > 0
            ? url("https://maps.apple.com/place", [
                  ["address", address],
                  ["name", name],
              ])
            : url("https://maps.apple.com/search", [["query", text]]);
    return {
        apple,
        google: url("https://www.google.com/maps/search/", [
            ["api", "1"],
            ["query", text],
        ]),
    };
}

/** Links that start directions to the place from the user's current location. `null` as for {@link mapLinks}. */
export function directionsLinks(location: Location): MapLinks | null {
    const coords = coordinatesOf(location);
    const destination = coords !== null ? `${coords.lat},${coords.lon}` : locationText(location);
    if (destination === null) return null;
    return {
        apple: url("https://maps.apple.com/directions", [["destination", destination]]),
        google: url("https://www.google.com/maps/dir/", [
            ["api", "1"],
            ["destination", destination],
        ]),
    };
}

/** Builds a URL with every value percent-encoded (spaces as %20, never `+`). Skips empty values. */
function url(base: string, params: ReadonlyArray<readonly [string, string | undefined]>): string {
    const query = params
        .filter((p): p is readonly [string, string] => p[1] !== undefined && p[1].length > 0)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(stripControls(v))}`)
        .join("&");
    return query.length > 0 ? `${base}?${query}` : base;
}

function stripControls(s: string): string {
    // Control characters (C0, DEL, C1) become spaces.
    return s.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").trim();
}
