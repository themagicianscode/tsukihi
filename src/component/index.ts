// The component's entry point. Importing it defines <tsukihi-picker>.
import { TsukihiPicker } from "./picker-element.ts";

export { icsBlob, now, systemTimeZone } from "./env.ts";
export { TsukihiPicker } from "./picker-element.ts";

/** The element's tag name. */
export const TAG = "tsukihi-picker";

if (globalThis.customElements !== undefined && customElements.get(TAG) === undefined) {
    customElements.define(TAG, TsukihiPicker);
}

declare global {
    interface HTMLElementTagNameMap {
        "tsukihi-picker": TsukihiPicker;
    }
}
