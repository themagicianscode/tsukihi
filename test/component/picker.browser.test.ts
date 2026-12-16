import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../src/component/index.ts";
import type { KoyomiPicker } from "../../src/component/index.ts";

// The element in a real browser engine: popover, focus, keyboard, forms.
// Dates are far from today, so the device clock doesn't change the results.

afterEach(async () => {
    document.body.replaceChildren();
    await page.viewport(1024, 768);
});

function mount(attrs: Readonly<Record<string, string>>): KoyomiPicker {
    const form = document.createElement("form");
    const picker = document.createElement("koyomi-picker");
    for (const [name, value] of Object.entries(attrs)) picker.setAttribute(name, value);
    form.append(picker);
    document.body.append(form);
    return picker;
}

const mountWarsaw = (): KoyomiPicker =>
    mount({
        mode: "datetime",
        value: "2031-03-10T09:00[Europe/Warsaw]",
        "time-zone": "Europe/Warsaw",
        locale: "en-GB",
    });

/** A single-date picker inside a disabled fieldset, once it shows as disabled. */
async function mountDisabled(): Promise<KoyomiPicker> {
    const picker = mount({ value: "2031-03-10", locale: "en-GB" });
    const fieldset = document.createElement("fieldset");
    picker.closest("form")?.append(fieldset);
    fieldset.append(picker);
    fieldset.disabled = true;
    await expect.poll(() => part(picker, "input", HTMLInputElement).disabled).toBe(true);
    return picker;
}

function part<T extends Element>(picker: KoyomiPicker, selector: string, type: new () => T): T {
    const node = picker.shadowRoot?.querySelector(selector);
    if (!(node instanceof type)) throw new Error(`no ${selector}`);
    return node;
}

const panelOpen = (picker: KoyomiPicker) =>
    part(picker, ".panel", HTMLElement).matches(":popover-open");
const focusedDate = (picker: KoyomiPicker) =>
    picker.shadowRoot?.activeElement?.getAttribute("data-date") ?? null;

async function open(picker: KoyomiPicker): Promise<void> {
    await userEvent.click(part(picker, "button[aria-label='Open calendar']", HTMLButtonElement));
    await expect.poll(() => panelOpen(picker)).toBe(true);
}

async function typeInto(input: HTMLInputElement, text: string): Promise<void> {
    await userEvent.clear(input);
    if (text !== "") await userEvent.type(input, text);
    await userEvent.keyboard("{Enter}");
}

describe("koyomi-picker", () => {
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
        const early = document.createElement("koyomi-picker");
        early.value = "2031-05-05";
        document.body.append(early);
        expect(early.value).toBe("2031-05-05");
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
        const picker = document.createElement("koyomi-picker");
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
});
