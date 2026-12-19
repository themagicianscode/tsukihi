import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
    mount,
    mountWarsaw,
    mountDisabled,
    part,
    panelOpen,
    focusedDate,
    open,
    typeInto,
} from "./browser.ts";

// The element in a real browser engine: popover, focus, keyboard, forms.

describe("tsukihi-picker", () => {
    it("opens on the committed day, picks with the keyboard and closes", async () => {
        const picker = mount({ name: "day", value: "2031-03-10", locale: "en-GB" });
        const changes: string[] = [];
        picker.addEventListener("change", () => changes.push(picker.value));
        await open(picker);
        expect(focusedDate(picker)).toBe("2031-03-10");
        expect(picker.shadowRoot?.querySelectorAll(".day[tabindex='0']")).toHaveLength(1);
        await userEvent.keyboard("{ArrowRight}{ArrowDown}{Enter}");
        expect(panelOpen(picker)).toBe(false);
        expect(picker.value).toBe("2031-03-18");
        expect(changes).toEqual(["2031-03-18"]);
        expect(part(picker, "input", HTMLInputElement).value).toBe("18/03/2031");
        const form = picker.closest("form");
        expect(form && new FormData(form).get("day")).toBe("2031-03-18");
    });

    it("closes a desktop range on the second pick, and Escape keeps the old value", async () => {
        const picker = mount({ mode: "range", value: "2031-03-10/2031-03-12", locale: "en-GB" });
        await open(picker);
        await userEvent.keyboard("{ArrowRight}{Enter}{ArrowRight}{ArrowRight}");
        expect(part(picker, "[data-look='preview-end']", HTMLElement)).toBeTruthy();
        await userEvent.keyboard("{Escape}");
        expect(panelOpen(picker)).toBe(false);
        expect(picker.value).toBe("2031-03-10/2031-03-12");
        await open(picker);
        await userEvent.keyboard("{ArrowRight}{Enter}{ArrowRight}{ArrowRight}{Enter}");
        expect(panelOpen(picker)).toBe(false);
        expect(picker.value).toBe("2031-03-11/2031-03-13");
    });

    it("joins the band to a hovered end that lies before the picked start", async () => {
        const picker = mount({ mode: "range", locale: "en-GB" });
        await open(picker);
        await userEvent.keyboard("{Enter}{ArrowLeft}{ArrowLeft}");
        const band = (look: string) => {
            const cell = part(picker, `[data-look='${look}']`, HTMLElement);
            const style = getComputedStyle(cell, "::before");
            return { half: cell.getBoundingClientRect().width / 2, style };
        };
        const start = band("preview-start");
        expect(Number.parseFloat(start.style.left)).toBeCloseTo(start.half, 1);
        const end = band("range-end");
        expect(Number.parseFloat(end.style.right)).toBeCloseTo(end.half, 1);
    });

    it("rounds the band off at the edges of a week, in line with the day circle", async () => {
        const picker = mount({ mode: "range", value: "2031-03-10/2031-03-20", locale: "en-GB" });
        await open(picker);
        const band = (date: string) => {
            const day = part(picker, `[data-date='${date}']`, HTMLElement);
            const cell = day.closest("td");
            if (cell === null) throw new Error(`no cell for ${date}`);
            const gap =
                (cell.getBoundingClientRect().width - day.getBoundingClientRect().width) / 2;
            return { gap, style: getComputedStyle(cell, "::before") };
        };
        const sunday = band("2031-03-16");
        expect(Number.parseFloat(sunday.style.right)).toBeCloseTo(sunday.gap, 1);
        expect(sunday.style.borderTopRightRadius).not.toBe("0px");
        const monday = band("2031-03-17");
        expect(Number.parseFloat(monday.style.left)).toBeCloseTo(monday.gap, 1);
        expect(monday.style.borderTopLeftRadius).not.toBe("0px");
    });

    it("waits for Done on the phone sheet", async () => {
        await page.viewport(390, 844);
        const picker = mount({ mode: "range", value: "2031-03-10/2031-03-12", locale: "en-GB" });
        await open(picker);
        await userEvent.keyboard("{ArrowRight}{Enter}{ArrowRight}{Enter}");
        expect(panelOpen(picker)).toBe(true);
        expect(picker.value).toBe("2031-03-10/2031-03-12");
        await userEvent.click(part(picker, "[data-action='DONE']", HTMLButtonElement));
        expect(panelOpen(picker)).toBe(false);
        expect(picker.value).toBe("2031-03-11/2031-03-12");
    });

    it("keeps invalid typed text with a message, and commits text that parses", async () => {
        const picker = mount({ value: "2031-03-10", min: "2031-01-01", locale: "en-GB" });
        const input = part(picker, "input", HTMLInputElement);
        const message = part(picker, ".message", HTMLElement);
        await typeInto(input, "31/02/2031");
        expect(message.textContent).toBe("February has 28 days in 2031.");
        expect(input.value).toBe("31/02/2031");
        expect(input.getAttribute("aria-invalid")).toBe("true");
        expect(picker.value).toBe("2031-03-10");
        await typeInto(input, "01/12/2030");
        expect(message.textContent).toBe("Pick 1 January 2031 or later.");
        await typeInto(input, "24/12/2031");
        expect(message.textContent).toBe("");
        expect(picker.value).toBe("2031-12-24");
        await typeInto(input, "");
        expect(picker.value).toBe("");
    });

    it("commits a date and time on Done, in the picker's zone", async () => {
        const picker = mountWarsaw();
        expect(part(picker, "input", HTMLInputElement).value).toBe("10/03/2031, 09:00");
        await open(picker);
        await userEvent.keyboard("{ArrowRight}{Enter}");
        expect(panelOpen(picker)).toBe(true);
        await userEvent.fill(part(picker, ".time-field input", HTMLInputElement), "18:30");
        expect(part(picker, ".zone-offset", HTMLElement).textContent).toBe("UTC+01:00");
        // The click blurs the time field first: its change event re-renders the panel.
        await userEvent.click(part(picker, "[data-action='DONE']", HTMLButtonElement));
        expect(picker.value).toBe("2031-03-11T18:30[Europe/Warsaw]");
    });

    it("moves left and right with the screen in right-to-left locales", async () => {
        const picker = mount({ value: "2031-03-10", locale: "ar-EG" });
        expect(picker.matches(":dir(rtl)")).toBe(true);
        await open(picker);
        await userEvent.keyboard("{ArrowLeft}");
        expect(focusedDate(picker)).toBe("2031-03-11");
    });

    it("restores the value attribute on form reset", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        picker.value = "2031-04-01";
        expect(picker.value).toBe("2031-04-01");
        picker.closest("form")?.reset();
        expect(picker.value).toBe("2031-03-10");
    });

    it("keeps text inputs at 16px or more, so iOS doesn't zoom on focus", async () => {
        await page.viewport(390, 844);
        const picker = mount({ mode: "datetime", locale: "en-GB" });
        await open(picker);
        for (const input of picker.shadowRoot?.querySelectorAll("input") ?? []) {
            expect(Number.parseFloat(getComputedStyle(input).fontSize)).toBeGreaterThanOrEqual(16);
        }
    });

    it("commits with Enter in the time field, and Clear empties the time too", async () => {
        const picker = mountWarsaw();
        await open(picker);
        await userEvent.click(part(picker, "[data-action='CLEAR']", HTMLButtonElement));
        const time = part(picker, ".time-field input", HTMLInputElement);
        expect(time.value).toBe("");
        expect(picker.value).toBe("");
        await userEvent.click(part(picker, "[data-date='2031-03-12']", HTMLButtonElement));
        await userEvent.type(time, "07:15");
        await userEvent.keyboard("{Enter}");
        expect(panelOpen(picker)).toBe(false);
        expect(picker.value).toBe("2031-03-12T07:15[Europe/Warsaw]");
    });

    it("keeps a changed value when another attribute changes, and a value set before connecting", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        picker.value = "2031-03-20";
        picker.setAttribute("max", "2031-12-31");
        picker.setAttribute("value", "2031-01-01");
        expect(picker.value).toBe("2031-03-20");
        const early = document.createElement("tsukihi-picker");
        early.value = "2031-05-05";
        document.body.append(early);
        expect(early.value).toBe("2031-05-05");
    });

    it("focuses a clicked button when the browser does not", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        await open(picker);
        const next = part(picker, "[data-move='month-next']", HTMLButtonElement);
        // WebKit on macOS does not focus a button on a mouse click. This copies that.
        next.addEventListener("mousedown", (e) => e.preventDefault());
        await userEvent.click(next);
        expect(picker.shadowRoot?.activeElement?.getAttribute("data-move")).toBe("month-next");
    });

    it("keeps focus on the month button after it changes the month", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        await open(picker);
        await userEvent.click(part(picker, "[data-move='month-next']", HTMLButtonElement));
        expect(picker.shadowRoot?.activeElement?.getAttribute("data-move")).toBe("month-next");
        expect(part(picker, ".title", HTMLElement).textContent).toBe("April 2031");
    });

    it("can't be used inside a disabled fieldset", async () => {
        const picker = await mountDisabled();
        expect(part(picker, "button[aria-label='Open calendar']", HTMLButtonElement).disabled).toBe(
            true,
        );
    });

    it("says which end is missing when a set range loses one", async () => {
        const picker = mount({ mode: "range", value: "2031-03-10/2031-03-12", locale: "en-GB" });
        const end = picker.shadowRoot?.querySelectorAll("input")[1];
        if (!(end instanceof HTMLInputElement)) throw new Error("no end field");
        await typeInto(end, "");
        expect(picker.shadowRoot?.querySelectorAll(".message")[1]?.textContent).toBe(
            "Add the end date.",
        );
        expect(picker.value).toBe("2031-03-10/2031-03-12");
    });

    it("sums up the range on the phone sheet while it is picked", async () => {
        await page.viewport(390, 844);
        const picker = mount({ mode: "range", value: "2031-03-10/2031-03-14", locale: "en-GB" });
        await open(picker);
        const summary = () => picker.shadowRoot?.querySelector(".summary")?.textContent;
        expect(summary()).toBe("10 Mar → 14 Mar4 nights");
        await userEvent.keyboard("{ArrowRight}{Enter}");
        expect(summary()).toBe("11 Mar → …Pick the end date.");
        await userEvent.keyboard("{ArrowRight}{Enter}");
        expect(summary()).toBe("11 Mar → 12 Mar1 night");
    });
});
