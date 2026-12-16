import { listTimeZones, type ISODate, type TimeZone, type WallTime } from "../core/index.ts";
import { el, icon } from "./dom.ts";
import { ZONE_WORDS } from "./messages.ts";
import { ICONS, iconButton, type ZoneText } from "./parts.ts";
import { cityOf, zoneText } from "./picker-text.ts";

// The opt-in zone selector (Paper: "Date-time and zone", ZoneOption). The
// list comes from Intl, so it matches the zones the browser can convert.

/** What the zone list shows: the zone in use, the search text and the day for offsets. */
export interface ZoneQuery {
    readonly current: TimeZone;
    readonly text: string;
    readonly date: ISODate;
    readonly time: WallTime | null;
}

/** A zone with its folded name and city, worked out once for the search. */
interface Searchable {
    readonly zone: TimeZone;
    readonly name: string;
    readonly city: string;
}

let searchable: readonly Searchable[] | null = null;

function zones(): readonly Searchable[] {
    searchable ??= listTimeZones().map((zone) => ({
        zone,
        name: folded(zone),
        city: folded(cityOf(zone)),
    }));
    return searchable;
}

/** Lower case, no accents and spaces for underscores, so "sao" finds America/Sao_Paulo. */
function folded(text: string): string {
    return text.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("_", " ").toLowerCase().trim();
}

/**
 * The zones whose IANA name contains every word of `text`, other than
 * `current`. Cities that start with the text come first: "lo" lists
 * Lome and London before Blanc-Sablon.
 */
export function zoneMatches(text: string, current: TimeZone): readonly TimeZone[] {
    const query = folded(text);
    const words = query.split(/\s+/).filter(Boolean);
    const found = zones().filter(
        (z) => z.zone !== current && words.every((word) => z.name.includes(word)),
    );
    const lead = found.filter((z) => z.city.startsWith(query));
    const rest = found.filter((z) => !z.city.startsWith(query));
    return [...lead, ...rest].map((z) => z.zone);
}

// Offsets depend on the day and time only, so typing in the search reuses them.
let texts = { key: "", byZone: new Map<TimeZone, ZoneText>() };

function textOf(zone: TimeZone, date: ISODate, time: WallTime | null): ZoneText {
    const key = `${date} ${time ?? ""}`;
    if (texts.key !== key) texts = { key, byZone: new Map() };
    let text = texts.byZone.get(zone);
    if (text === undefined) {
        text = zoneText(zone, date, time);
        texts.byZone.set(zone, text);
    }
    return text;
}

/** The zone panel's header: a back button and its title. */
export function zoneHeader(titleId: string): HTMLElement {
    const back = iconButton("prev", ZONE_WORDS.back);
    back.dataset["panel"] = "time";
    back.classList.add("back");
    const title = el("h2", { class: "zone-title", id: titleId }, ZONE_WORDS.title);
    return el("div", { class: "header zone-header" }, back, title);
}

/** ZoneOption: a button with the city, the IANA name and the offset. */
function zoneOption(text: ZoneText, selected: boolean): HTMLButtonElement {
    const check = el("span", { class: "check" });
    if (selected) check.append(icon(ICONS.check));
    const names = el(
        "span",
        { class: "zone-names" },
        el("span", { class: "zone-city" }, text.city),
        el("span", { class: "zone-id" }, text.zone),
    );
    const option = el(
        "button",
        { type: "button", class: "zone-option", "aria-pressed": String(selected) },
        check,
        names,
        el("span", { class: "zone-offset" }, text.offset),
    );
    option.dataset["zone"] = text.zone;
    return option;
}

const label = (text: string) => el("p", { class: "zone-section" }, text);

/**
 * The zone in use, then the zones that match the search text. Matches for
 * a search carry `data-result`: Enter in the search picks the first one.
 */
export function zoneList(query: ZoneQuery): HTMLElement {
    const option = (zone: TimeZone) =>
        zoneOption(textOf(zone, query.date, query.time), zone === query.current);
    const search = query.text.trim();
    const matches = zoneMatches(search, query.current).map(option);
    for (const match of matches) match.toggleAttribute("data-result", search !== "");
    const list = el(
        "div",
        { class: "zone-list" },
        label(ZONE_WORDS.current),
        option(query.current),
    );
    if (matches.length === 0) list.append(label(ZONE_WORDS.none(search)));
    else
        list.append(label(search === "" ? ZONE_WORDS.all : ZONE_WORDS.results(search)), ...matches);
    return list;
}
