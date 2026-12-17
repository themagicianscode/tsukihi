/** A place an event happens. Give coordinates when known; they are the most precise. */
export interface Location {
    /** A short name, such as "Old Town Square". */
    readonly name?: string;
    /** A postal address or other free-text description. */
    readonly address?: string;
    /** Latitude in degrees, -90 to 90. */
    readonly lat?: number;
    /** Longitude in degrees, -180 to 180. */
    readonly lon?: number;
}

/** Latitude and longitude, validated and rounded to 6 decimals (about 11 cm). */
export interface Coordinates {
    readonly lat: number;
    readonly lon: number;
}

/** The location's coordinates if both are present and in range, else `null`. */
export function coordinatesOf(location: Location): Coordinates | null {
    const { lat, lon } = location;
    // Stryker disable next-line ConditionalExpression,LogicalOperator: Number.isFinite also refuses undefined. This line only narrows the type.
    if (lat === undefined || lon === undefined) return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { lat: round6(lat), lon: round6(lon) };
}

/** One line of text describing the place: "name, address", either part, or `null`. */
export function locationText(location: Location): string | null {
    const parts = [location.name, location.address]
        .map((p) => p?.trim() ?? "")
        .filter((p) => p.length > 0);
    return parts.length > 0 ? parts.join(", ") : null;
}

function round6(n: number): number {
    return Math.round(n * 1e6) / 1e6;
}
