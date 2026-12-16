// The component's entry point. Importing it defines <koyomi-picker>.
import { KoyomiPicker } from "./picker-element.ts";

export { icsBlob, now, systemTimeZone } from "./env.ts";
export { KoyomiPicker } from "./picker-element.ts";

/** The element's tag name. */
export const TAG = "koyomi-picker";

if (globalThis.customElements !== undefined && customElements.get(TAG) === undefined) {
    customElements.define(TAG, KoyomiPicker);
}

declare global {
    interface HTMLElementTagNameMap {
        "koyomi-picker": KoyomiPicker;
    }
}
