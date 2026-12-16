import { daysBetween, type Locale, type RangeDraft } from "../core/index.ts";
import { el } from "./dom.ts";
import { nightsText } from "./messages.ts";
import { shortDayText } from "./picker-text.ts";

// The phone sheet's summary line (Paper: "Phone · Range sheet"). The sheet
// covers the fields, so this line shows the range while it is picked.

/** `24 Dec → 28 Dec` and `4 nights`, or `24 Dec → …` while the end is open. */
export function rangeSummary(draft: RangeDraft, locale: Locale, rtl: boolean): HTMLElement | null {
    if (draft.kind === "empty") return null;
    const start = draft.kind === "start" ? draft.start : draft.range.start;
    const end = draft.kind === "complete" ? draft.range.end : null;
    // The arrow points from the start to the end in the reading direction.
    const arrow = rtl ? "←" : "→";
    const endText = end === null ? "…" : shortDayText(end, locale);
    const note = nightsText(end === null ? null : daysBetween(start, end));
    return el(
        "p",
        { class: "summary", "aria-live": "polite" },
        el("span", { class: "summary-days" }, `${shortDayText(start, locale)} ${arrow} ${endText}`),
        el("span", { class: "summary-note" }, note),
    );
}
