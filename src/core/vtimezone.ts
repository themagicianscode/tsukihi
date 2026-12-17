import type { Instant, TimeZone } from "./brand.ts";
import { pad } from "./date.ts";
import { RRULE_DAYS } from "./recurrence.ts";

/** One change of offset: the wall time just before it, and the offsets (seconds) around it. */
export interface Change {
    readonly local: Temporal.PlainDateTime;
    readonly from: number;
    readonly to: number;
}

// Past these, yearly rules carry on in the reader's calendar, and listed changes stop.
const OPEN_YEARS = 30;
const MAX_YEARS = 200;

/**
 * RFC 5545 VTIMEZONE lines for `timeZone`, from `from` to `until` (epoch ms,
 * `null`: open-ended). When the zone changes on the same
 * weekday rule every year, two observances with a yearly RRULE describe it.
 * Otherwise each change is listed.
 */
export function vtimezoneLines(timeZone: TimeZone, from: Instant, until: number | null): string[] {
    const start = Temporal.Instant.fromEpochMilliseconds(from).toZonedDateTimeISO(timeZone);
    const years = until === null ? OPEN_YEARS : MAX_YEARS;
    const end = Math.min(until ?? Infinity, start.add({ years }).epochMilliseconds);
    const { changes, ongoing } = changesAround(start, end);
    const rules = ongoing ? yearlyRules(changes) : null;
    const body = rules ?? changes.map((change) => observance(change, null));
    return ["BEGIN:VTIMEZONE", `TZID:${timeZone}`, ...body.flat(), "END:VTIMEZONE"];
}

/**
 * The change in force at `start`, then every change until `end`. A zone
 * with none gets a fixed offset since 1970. `ongoing`: the zone still
 * changes after `end`, so a yearly rule may carry on. Apia stopped in 2021.
 */
function changesAround(
    start: Temporal.ZonedDateTime,
    end: number,
): { changes: Change[]; ongoing: boolean } {
    const probe = start.add({ nanoseconds: 1 });
    const later: Change[] = [];
    let next = probe.getTimeZoneTransition("next");
    while (next !== null && next.epochMilliseconds <= end) {
        later.push(changeAt(next));
        next = next.getTimeZoneTransition("next");
    }
    const offset = seconds(start.offsetNanoseconds);
    if (later.length === 0) {
        const local = new Temporal.PlainDateTime(1970, 1, 1);
        // Stryker disable next-line BooleanLiteral: yearlyRules needs four changes, so one fixed change is listed either way.
        return { changes: [{ local, from: offset, to: offset }], ongoing: false };
    }
    // Before the zone's first known change, its first offset holds from the start on.
    const previous = probe.getTimeZoneTransition("previous");
    const first =
        previous === null
            ? { local: start.toPlainDateTime(), from: offset, to: offset }
            : changeAt(previous);
    return { changes: [first, ...later], ongoing: next !== null };
}

function changeAt(transition: Temporal.ZonedDateTime): Change {
    const before = transition.subtract({ nanoseconds: 1 });
    return {
        local: before.toPlainDateTime().add({ nanoseconds: 1 }),
        from: seconds(before.offsetNanoseconds),
        to: seconds(transition.offsetNanoseconds),
    };
}

/**
 * Two observances with yearly rules, when the changes alternate between two
 * kinds and each kind falls on the same weekday rule in consecutive years.
 */
export function yearlyRules(changes: readonly Change[]): string[][] | null {
    if (changes.length < 4) return null;
    const [a, b] = changes;
    // Stryker disable next-line ConditionalExpression,LogicalOperator: the length check holds them. This narrows the types.
    if (a === undefined || b === undefined) return null;
    if (a.to !== b.from || b.to !== a.from) return null;
    const ruleA = ruleOf(changes.filter((_, i) => i % 2 === 0));
    const ruleB = ruleOf(changes.filter((_, i) => i % 2 === 1));
    return ruleA === null || ruleB === null ? null : [observance(a, ruleA), observance(b, ruleB)];
}

/** `RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU` when every change in `group` follows it. */
function ruleOf(group: readonly Change[]): string | null {
    const [first] = group;
    // Stryker disable next-line ConditionalExpression: yearlyRules gives every group two or more changes.
    if (first === undefined) return null;
    const same = group.every(
        (c, i) =>
            c.from === first.from &&
            c.to === first.to &&
            c.local.year === first.local.year + i &&
            c.local.month === first.local.month &&
            c.local.dayOfWeek === first.local.dayOfWeek &&
            c.local.hour === first.local.hour &&
            c.local.minute === first.local.minute &&
            c.local.second === first.local.second,
    );
    // Stryker disable next-line StringLiteral,LogicalOperator: dayOfWeek is always 1 to 7.
    const days = same ? dayRule(group, RRULE_DAYS[first.local.dayOfWeek - 1] ?? "SU") : null;
    if (days === null) return null;
    return `RRULE:FREQ=YEARLY;BYMONTH=${first.local.month};${days}`;
}

/**
 * Which weekday of the month: the last one (`-1SU`), a week number (`2SU`),
 * or the first one on or after a day (Chile: `BYDAY=SU;BYMONTHDAY=2,...,8`).
 */
function dayRule(group: readonly Change[], day: string): string | null {
    if (group.every(({ local }) => local.day + 7 > local.daysInMonth)) return `BYDAY=-1${day}`;
    const weeks = new Set(group.map(({ local }) => Math.ceil(local.day / 7)));
    const [week] = weeks;
    // Stryker disable next-line ConditionalExpression: a set of size 1 has a first value.
    if (weeks.size === 1 && week !== undefined) return `BYDAY=${week}${day}`;
    const first = Math.min(...group.map(({ local }) => local.day));
    if (group.some(({ local }) => local.day > first + 6)) return null;
    // A first day past 25 is always a last-weekday rule above, so the window ends by day 31.
    const window = Array.from({ length: 7 }, (_, i) => first + i);
    return `BYDAY=${day};BYMONTHDAY=${window.join(",")}`;
}

function observance(change: Change, rule: string | null): string[] {
    const kind = change.to > change.from ? "DAYLIGHT" : "STANDARD";
    return [
        `BEGIN:${kind}`,
        `DTSTART:${localStamp(change.local)}`,
        `TZOFFSETFROM:${offsetText(change.from)}`,
        `TZOFFSETTO:${offsetText(change.to)}`,
        ...(rule === null ? [] : [rule]),
        `END:${kind}`,
    ];
}

/** `20260329T020000`: a wall time with no zone, as RFC 5545 DATE-TIME form 1. */
function localStamp(t: Temporal.PlainDateTime): string {
    const date = `${pad(t.year, 4)}${pad(t.month, 2)}${pad(t.day, 2)}`;
    return `${date}T${pad(t.hour, 2)}${pad(t.minute, 2)}${pad(t.second, 2)}`;
}

/** `+0100`, or `+002124` when the offset has seconds (old local mean times). */
function offsetText(total: number): string {
    const sign = total < 0 ? "-" : "+";
    const abs = Math.abs(total);
    const s = abs % 60;
    const hm = `${pad(Math.floor(abs / 3600), 2)}${pad(Math.floor(abs / 60) % 60, 2)}`;
    return `${sign}${hm}${s === 0 ? "" : pad(s, 2)}`;
}

function seconds(nanoseconds: number): number {
    return Math.round(nanoseconds / 1e9);
}
