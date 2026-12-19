import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import type { TsukihiPicker } from "../../src/component/index.ts";
import { focusedDate, mount, mountWarsaw, open, panelOpen, part } from "./browser.ts";

// The month and year wheel: the header's title opens it in place of the grid.

const toggle = (picker: TsukihiPicker) => part(picker, "[data-wheel='toggle']", HTMLButtonElement);
const column = (picker: TsukihiPicker, kind: "month" | "year") =>
    part(picker, `.wheel-${kind}`, HTMLElement);
const active = (picker: TsukihiPicker) => picker.shadowRoot?.activeElement ?? null;
const title = (picker: TsukihiPicker) => part(picker, ".title", HTMLElement).textContent;

async function openWheel(picker: TsukihiPicker): Promise<void> {
    await open(picker);
    await userEvent.click(toggle(picker));
    expect(active(picker)).toBe(column(picker, "month"));
}

describe("tsukihi-picker: month and year wheel", () => {
    it("opens from the title in place of the grid, and closes back to it", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        await openWheel(picker);
        expect(toggle(picker).getAttribute("aria-expanded")).toBe("true");
        expect(picker.shadowRoot?.querySelector(".grid")).toBeNull();
        expect(picker.shadowRoot?.querySelector("[data-move='month-prev']")).toBeNull();
        expect(column(picker, "month").getAttribute("aria-valuetext")).toBe("March");
        expect(column(picker, "year").getAttribute("aria-valuenow")).toBe("2031");
        await userEvent.click(toggle(picker));
        expect(toggle(picker).getAttribute("aria-expanded")).toBe("false");
        expect(picker.shadowRoot?.querySelector(".grid")).not.toBeNull();
    });

    it("steps the month and the year with the arrow keys", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        await openWheel(picker);
        await userEvent.keyboard("{ArrowDown}{ArrowDown}");
        expect(title(picker)).toBe("May 2031");
        column(picker, "year").focus();
        await userEvent.keyboard("{ArrowUp}");
        expect(title(picker)).toBe("May 2030");
        expect(active(picker)).toBe(column(picker, "year"));
    });

    it("closes with Escape and leaves the picker open on the same day", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        await openWheel(picker);
        await userEvent.keyboard("{ArrowDown}{Escape}");
        expect(panelOpen(picker)).toBe(true);
        expect(active(picker)).toBe(toggle(picker));
        await userEvent.keyboard("{Escape}");
        expect(panelOpen(picker)).toBe(false);
        await open(picker);
        expect(focusedDate(picker)).toBe("2031-03-10");
    });

    it("closes only the wheel on Escape from the title too", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        await openWheel(picker);
        toggle(picker).focus();
        await userEvent.keyboard("{Escape}");
        expect(panelOpen(picker)).toBe(true);
        expect(toggle(picker).getAttribute("aria-expanded")).toBe("false");
    });

    it("shows the month a column comes to rest on", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        await openWheel(picker);
        const year = column(picker, "year");
        year.scrollTop += 2 * 44;
        await expect.poll(() => title(picker)).toBe("March 2033");
        const month = column(picker, "month");
        month.scrollTop -= 44;
        await expect.poll(() => title(picker)).toBe("February 2033");
    });

    it("keeps the years inside min and max", async () => {
        const picker = mount({ value: "2031-03-10", min: "2029-01-01", max: "2032-12-31" });
        await openWheel(picker);
        const year = column(picker, "year");
        expect([year.getAttribute("aria-valuemin"), year.getAttribute("aria-valuemax")]).toEqual([
            "2029",
            "2032",
        ]);
        year.focus();
        await userEvent.keyboard("{ArrowDown}{ArrowDown}");
        expect(title(picker)).toBe("March 2032");
    });

    it("reads both columns when they come to rest, at any cell size", async () => {
        const picker = mount({ value: "2031-03-10", locale: "en-GB" });
        picker.style.setProperty("--tsukihi-spacing-cell", "56px");
        await openWheel(picker);
        column(picker, "year").scrollTop += 2 * 56;
        column(picker, "month").scrollTop += 56;
        await expect.poll(() => title(picker)).toBe("April 2033");
    });

    it("moves a date-time picker's focus on the grid, not the time", async () => {
        const picker = mountWarsaw();
        await openWheel(picker);
        await userEvent.keyboard("{ArrowDown}{Enter}");
        expect(title(picker)).toBe("April 2031");
        expect(picker.value).toBe("2031-03-10T09:00[Europe/Warsaw]");
    });
});
