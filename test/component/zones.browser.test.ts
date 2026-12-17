import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import type { TsukihiPicker } from "../../src/component/index.ts";
import { mount, open, panelOpen, part } from "./browser.ts";

// The opt-in zone selector: the globe opens a searchable list of zones.

const mountZones = (): TsukihiPicker =>
    mount({
        mode: "datetime",
        value: "2031-03-10T09:00[Europe/Warsaw]",
        "time-zone": "Europe/Warsaw",
        "zone-selector": "",
        locale: "en-GB",
    });

const active = (picker: TsukihiPicker) => picker.shadowRoot?.activeElement ?? null;
const search = (picker: TsukihiPicker) => part(picker, ".zones input", HTMLInputElement);

async function openZones(picker: TsukihiPicker): Promise<void> {
    await open(picker);
    await userEvent.click(part(picker, "[data-panel='zones']", HTMLButtonElement));
    expect(active(picker)).toBe(search(picker));
}

describe("tsukihi-picker: zone selector", () => {
    it("shows no globe button unless the zone-selector attribute is set", async () => {
        const picker = mount({ mode: "datetime", "time-zone": "Europe/Warsaw", locale: "en-GB" });
        await open(picker);
        expect(picker.shadowRoot?.querySelector("[data-panel='zones']")).toBeNull();
    });

    it("finds a zone by search, picks it with Enter and commits it on Done", async () => {
        const picker = mountZones();
        await openZones(picker);
        expect(
            part(picker, ".zone-option[aria-pressed='true']", HTMLButtonElement).dataset["zone"],
        ).toBe("Europe/Warsaw");
        await userEvent.type(search(picker), "tokyo");
        const options = picker.shadowRoot?.querySelectorAll(".zone-option") ?? [];
        expect([...options].map((o) => o.getAttribute("data-zone"))).toEqual([
            "Europe/Warsaw",
            "Asia/Tokyo",
        ]);
        await userEvent.keyboard("{Enter}");
        expect(active(picker)?.getAttribute("data-panel")).toBe("zones");
        expect(part(picker, ".time-row .zone-id", HTMLElement).textContent).toBe("Asia/Tokyo");
        await userEvent.click(part(picker, "[data-action='DONE']", HTMLButtonElement));
        expect(panelOpen(picker)).toBe(false);
        expect(picker.value).toBe("2031-03-10T09:00[Asia/Tokyo]");
    });

    it("moves through the list with the arrow keys, and back closes it", async () => {
        const picker = mountZones();
        await openZones(picker);
        await userEvent.type(search(picker), "sao paulo");
        await userEvent.keyboard("{ArrowDown}");
        expect(active(picker)?.getAttribute("data-zone")).toBe("America/Sao_Paulo");
        await userEvent.keyboard("{ArrowUp}{ArrowUp}");
        expect(active(picker)).toBe(search(picker));
        await userEvent.click(part(picker, "[data-panel='time']", HTMLButtonElement));
        expect(part(picker, ".time-row .zone-id", HTMLElement).textContent).toBe("Europe/Warsaw");
        expect(part(picker, ".zones", HTMLElement).checkVisibility()).toBe(false);
    });

    it("says when no zone matches", async () => {
        const picker = mountZones();
        await openZones(picker);
        await userEvent.type(search(picker), "atlantis");
        expect(part(picker, ".zone-list", HTMLElement).textContent).toContain(
            "No zones match “atlantis”.",
        );
    });

    it("keeps the zone on Enter before a search", async () => {
        const picker = mountZones();
        await openZones(picker);
        await userEvent.keyboard("{Enter}");
        expect(part(picker, ".time-row .zone-id", HTMLElement).textContent).toBe("Europe/Warsaw");
    });

    it("keeps the globe in place when the time field shows a message", async () => {
        const picker = mountZones();
        await open(picker);
        const globe = part(picker, "[data-panel='zones']", HTMLButtonElement);
        const row = part(picker, ".time-row", HTMLElement);
        // The panel itself can move as it grows, so measure from the row.
        const offset = () => globe.getBoundingClientRect().top - row.getBoundingClientRect().top;
        const before = offset();
        await userEvent.fill(part(picker, ".time-field input", HTMLInputElement), "25:99");
        await userEvent.keyboard("{Tab}");
        expect(part(picker, ".time-field .message", HTMLElement).textContent).not.toBe("");
        expect(offset()).toBe(before);
    });

    it("shows the time field's message when Done can't read the time", async () => {
        const picker = mountZones();
        await open(picker);
        await userEvent.fill(part(picker, ".time-field input", HTMLInputElement), "25:99");
        await userEvent.keyboard("{Tab}");
        await userEvent.click(part(picker, "[data-panel='zones']", HTMLButtonElement));
        expect(part(picker, ".time-field", HTMLElement).checkVisibility()).toBe(false);
        await userEvent.click(part(picker, "[data-action='DONE']", HTMLButtonElement));
        expect(part(picker, ".time-field", HTMLElement).checkVisibility()).toBe(true);
        expect(part(picker, ".time-field .message", HTMLElement).textContent).not.toBe("");
        expect(panelOpen(picker)).toBe(true);
    });
});
