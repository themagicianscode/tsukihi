import {
    datePattern,
    timeWords,
    type DatePattern,
    type TimeWords,
    type Weekday,
    dateTimePicker,
    fromInstant,
    weekStart,
    type PickerConfig,
    parseDate,
    parseTimeZone,
    rangePicker,
    singlePicker,
    type DateConstraints,
    type Locale,
    type PickerState,
    type TimeZone,
} from "../core/index.ts";
import { now, systemTimeZone } from "./env.ts";
import { parseRangeText, parseZonedText } from "./value.ts";

// The element's attributes, read into one value. Bad attribute values fall
// back to the defaults instead of throwing, as built-in inputs do.

type Mode = PickerState["mode"];

/** Everything the attributes set. */
export interface Settings {
    readonly mode: Mode;
    readonly locale: Locale;
    /** One label per field: the start and end labels for a range. */
    readonly labels: readonly string[];
    readonly min: DateConstraints["min"];
    readonly max: DateConstraints["max"];
    /** The zone for new date-time values. */
    readonly timeZone: TimeZone;
    readonly zoneSelector: boolean;
    /** The locale's typed-input words and first weekday, read once per build. */
    readonly pattern: DatePattern;
    readonly words: TimeWords;
    readonly weekStart: Weekday;
}

/** The attributes the element watches. */
export const ATTRIBUTES = [
    "mode",
    "value",
    "min",
    "max",
    "locale",
    "label",
    "end-label",
    "time-zone",
    "zone-selector",
] as const;

const MODES: readonly Mode[] = ["single", "range", "datetime"];

/** The settings of `element` from its attributes. */
export function readSettings(element: Element): Settings {
    const attr = (name: string) => element.getAttribute(name);
    const mode = MODES.find((m) => m === attr("mode")) ?? "single";
    const label = attr("label") ?? defaultLabel(mode);
    const locale = localeOf(element);
    return {
        mode,
        locale,
        pattern: datePattern(locale),
        words: timeWords(locale),
        weekStart: weekStart(locale),
        labels: mode === "range" ? [label, attr("end-label") ?? "End date"] : [label],
        min: parseDate(attr("min") ?? "") ?? undefined,
        max: parseDate(attr("max") ?? "") ?? undefined,
        timeZone: parseTimeZone(attr("time-zone") ?? "") ?? systemTimeZone(),
        zoneSelector: element.hasAttribute("zone-selector"),
    };
}

function defaultLabel(mode: Mode): string {
    if (mode === "range") return "Start date";
    return mode === "datetime" ? "Date and time" : "Date";
}

/** The `locale` attribute, else the nearest `lang`, else the browser's language. */
function localeOf(element: Element): Locale {
    const tag = element.getAttribute("locale") ?? element.closest("[lang]")?.getAttribute("lang");
    const candidates = [tag, navigator.language].filter((t): t is string => Boolean(t));
    for (const candidate of candidates) {
        try {
            return new Intl.Locale(candidate).toString();
        } catch {
            // Not a BCP 47 tag: try the next one.
        }
    }
    return "en";
}

/** A closed picker holding the value in `text` (the `value` attribute), or empty. */
export function stateOf(settings: Settings, text: string): PickerState {
    switch (settings.mode) {
        case "single":
            return singlePicker(parseDate(text));
        case "range":
            return rangePicker(parseRangeText(text));
        case "datetime":
            return dateTimePicker(settings.timeZone, settings.zoneSelector, parseZonedText(text));
    }
}

/** The phone sheet's breakpoint, from the Paper token --breakpoint-sheet. */
const SHEET = "(max-width: 480px)";

/** The reducer's settings now: today on the device clock, and the sheet if the screen is narrow. */
export function configOf(settings: Settings, disabled: DateConstraints["disabled"]): PickerConfig {
    const { min, max } = settings;
    return {
        constraints: { ...(min && { min }), ...(max && { max }), ...(disabled && { disabled }) },
        today: fromInstant(now(), systemTimeZone()).date,
        weekStart: settings.weekStart,
        closeOnComplete: !matchMedia(SHEET).matches,
    };
}
