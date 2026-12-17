import { describe, expect, it } from "vitest";
import { type Change, yearlyRules } from "../../src/core/vtimezone.ts";

const WINTER = 3600;
const SUMMER = 7200;

function change(when: string, from: number, to: number): Change {
    return { local: Temporal.PlainDateTime.from(when), from, to };
}

const autumn = (when: string) => change(when, SUMMER, WINTER);
const spring = (when: string) => change(when, WINTER, SUMMER);

// Warsaw: last Sunday of October at 03:00, last Sunday of March at 02:00.
const warsaw = [
    autumn("2025-10-26T03:00"),
    spring("2026-03-29T02:00"),
    autumn("2026-10-25T03:00"),
    spring("2027-03-28T02:00"),
];

function rulesOf(changes: readonly Change[]): string[] | null {
    return (
        yearlyRules(changes)?.map((lines) => lines.find((l) => l.startsWith("RRULE")) ?? "") ?? null
    );
}

function withThird(replacement: Change): Change[] {
    return warsaw.map((c, i) => (i === 2 ? replacement : c));
}

describe("yearly rules", () => {
    it("needs four changes that alternate between two offsets", () => {
        expect(rulesOf(warsaw)).toEqual([
            "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
            "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
        ]);
        expect(rulesOf(warsaw.slice(0, 3))).toBeNull();
        const otherFrom = warsaw.map((c, i) => (i % 2 === 1 ? { ...c, from: 0 } : c));
        expect(rulesOf(otherFrom)).toBeNull();
        const otherTo = warsaw.map((c, i) => (i % 2 === 1 ? { ...c, to: 10_800 } : c));
        expect(rulesOf(otherTo)).toBeNull();
    });

    it("needs the same offsets, month, weekday and time in consecutive years", () => {
        const broken = [
            change("2026-10-25T03:00", SUMMER + 1, WINTER),
            change("2026-10-25T03:00", SUMMER, WINTER + 1),
            autumn("2027-10-31T03:00"),
            autumn("2026-11-29T03:00"),
            autumn("2026-10-31T03:00"),
            autumn("2026-10-25T04:00"),
            autumn("2026-10-25T03:30"),
            autumn("2026-10-25T03:00:01"),
        ];
        for (const third of broken) expect(rulesOf(withThird(third))).toBeNull();
    });

    it("names the weekday and tells the last week from the fourth", () => {
        const fridays = [
            autumn("2025-10-31T03:00"),
            spring("2026-03-27T02:00"),
            autumn("2026-10-30T03:00"),
            spring("2027-03-26T02:00"),
        ];
        expect(rulesOf(fridays)?.[0]).toBe("RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1FR");
        // 25 October 2026 is the last Sunday, 24 October 2027 is the fourth of five.
        const fourth = [
            autumn("2026-10-25T03:00"),
            spring("2027-03-28T02:00"),
            autumn("2027-10-24T03:00"),
            spring("2028-03-26T02:00"),
        ];
        expect(rulesOf(fourth)?.[0]).toBe("RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=4SU");
    });
});
