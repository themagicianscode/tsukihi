import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import {
    mount,
    mountWarsaw,
    mountDisabled,
    part,
    panelOpen,
    focusedDate,
    open,
} from "./browser.ts";

// Edge cases that reviews found: rebuilds, detached elements, refused picks.

describe("tsukihi-picker: edge cases from review", () => {
    it("keeps the panel open when Done is pressed with a time that doesn't parse", async () => {
        const picker = mountWarsaw();
        await open(picker);
        await userEvent.keyboard("{ArrowRight}{Enter}");
        await userEvent.fill(part(picker, ".time-field input", HTMLInputElement), "25:00");
        await userEvent.click(part(picker, "[data-action='DONE']", HTMLButtonElement));
        expect(panelOpen(picker)).toBe(true);
        expect(picker.value).toBe("2031-03-10T09:00[Europe/Warsaw]");
    });

    it("changes the month from the time field of a date-time picker", async () => {
        const picker = mount({ mode: "datetime", value: "2031-03-10T09:00[UTC]", locale: "en-GB" });
        await open(picker);
        await userEvent.click(part(picker, ".time-field input", HTMLInputElement));
        await userEvent.click(part(picker, "[data-move='month-next']", HTMLButtonElement));
        expect(part(picker, ".title", HTMLElement).textContent).toBe("April 2031");
    });

    it("stays disabled when a new mode rebuilds it", async () => {
        const picker = await mountDisabled();
        picker.setAttribute("mode", "range");
        for (const input of picker.shadowRoot?.querySelectorAll("input") ?? []) {
            expect(input.disabled).toBe(true);
        }
    });

    it("reads the mode attribute for a value set before connecting", async () => {
        const picker = document.createElement("tsukihi-picker");
        picker.setAttribute("mode", "range");
        picker.value = "2031-03-10/2031-03-12";
        document.body.append(picker);
        expect(picker.value).toBe("2031-03-10/2031-03-12");
    });

    it("shows Gregorian months in locales with another default calendar", async () => {
        const picker = mount({ value: "2031-03-10", locale: "fa-IR" });
        await open(picker);
        expect(part(picker, ".title", HTMLElement).textContent).toContain("۲۰۳۱");
    });

    it("follows a new locale's direction unless the page set one", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        expect(picker.dir).toBe("ltr");
        picker.setAttribute("locale", "ar-EG");
        expect(picker.matches(":dir(rtl)")).toBe(true);
        picker.dir = "ltr";
        picker.setAttribute("locale", "he-IL");
        expect(picker.dir).toBe("ltr");
    });

    it("applies attribute changes made while detached when it connects again", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        picker.remove();
        picker.setAttribute("mode", "range");
        document.body.append(picker);
        expect(picker.shadowRoot?.querySelectorAll(".field input")).toHaveLength(2);
    });

    it("keeps the seconds of a time when Done confirms it untouched", async () => {
        const picker = mount({
            mode: "datetime",
            value: "2031-03-10T09:15:42[Europe/Warsaw]",
            "time-zone": "Europe/Warsaw",
            locale: "en-GB",
        });
        const changes: string[] = [];
        picker.addEventListener("change", () => changes.push(picker.value));
        await open(picker);
        await userEvent.click(part(picker, "[data-action='DONE']", HTMLButtonElement));
        expect(panelOpen(picker)).toBe(false);
        expect(picker.value).toBe("2031-03-10T09:15:42[Europe/Warsaw]");
        expect(changes).toEqual([]);
    });

    it("doesn't pick another day on Enter after a click on a disabled day", async () => {
        const picker = mount({ min: "2031-03-10", locale: "en-GB" });
        await open(picker);
        expect(focusedDate(picker)).toBe("2031-03-10");
        await userEvent.click(part(picker, "[data-date='2031-03-09']", HTMLButtonElement), {
            force: true,
        });
        expect(focusedDate(picker)).toBe("2031-03-09");
        await userEvent.keyboard("{Enter}");
        expect(picker.value).toBe("");
        expect(panelOpen(picker)).toBe(true);
    });
});
