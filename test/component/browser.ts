import { afterEach, expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../src/component/index.ts";
import type { TsukihiPicker } from "../../src/component/index.ts";

// Shared setup for the browser tests: mount a picker, find its parts, open it.
// Dates are far from today, so the device clock doesn't change the results.

afterEach(async () => {
    document.body.replaceChildren();
    await page.viewport(1024, 768);
});

export function mount(attrs: Readonly<Record<string, string>>): TsukihiPicker {
    const form = document.createElement("form");
    const picker = document.createElement("tsukihi-picker");
    for (const [name, value] of Object.entries(attrs)) picker.setAttribute(name, value);
    form.append(picker);
    document.body.append(form);
    return picker;
}

export const mountWarsaw = (): TsukihiPicker =>
    mount({
        mode: "datetime",
        value: "2031-03-10T09:00[Europe/Warsaw]",
        "time-zone": "Europe/Warsaw",
        locale: "en-GB",
    });

/** A single-date picker inside a disabled fieldset, once it shows as disabled. */
export async function mountDisabled(): Promise<TsukihiPicker> {
    const picker = mount({ value: "2031-03-10", locale: "en-GB" });
    const fieldset = document.createElement("fieldset");
    picker.closest("form")?.append(fieldset);
    fieldset.append(picker);
    fieldset.disabled = true;
    await expect.poll(() => part(picker, "input", HTMLInputElement).disabled).toBe(true);
    return picker;
}

export function part<T extends Element>(
    picker: TsukihiPicker,
    selector: string,
    type: new () => T,
): T {
    const node = picker.shadowRoot?.querySelector(selector);
    if (!(node instanceof type)) throw new Error(`no ${selector}`);
    return node;
}

export const panelOpen = (picker: TsukihiPicker): boolean =>
    part(picker, ".panel", HTMLElement).matches(":popover-open");
export const focusedDate = (picker: TsukihiPicker): string | null =>
    picker.shadowRoot?.activeElement?.getAttribute("data-date") ?? null;

export async function open(picker: TsukihiPicker): Promise<void> {
    await userEvent.click(part(picker, "button[aria-label='Open calendar']", HTMLButtonElement));
    await expect.poll(() => panelOpen(picker)).toBe(true);
}

export async function typeInto(input: HTMLInputElement, text: string): Promise<void> {
    await userEvent.clear(input);
    if (text !== "") await userEvent.type(input, text);
    await userEvent.keyboard("{Enter}");
}
