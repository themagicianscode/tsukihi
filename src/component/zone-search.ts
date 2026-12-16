import { el, icon } from "./dom.ts";
import { ZONE_WORDS } from "./messages.ts";
import { field, ICONS, type FieldParts } from "./parts.ts";

// The zone search field and the list's place under it. The field stays in
// the panel while the list changes, so typing keeps focus.

const STEPS: ReadonlyMap<string, number> = new Map([
    ["ArrowDown", 1],
    ["ArrowUp", -1],
]);

export class ZoneSearch {
    readonly field: FieldParts;
    /** Where the element puts the zone list. */
    readonly list: HTMLElement = el("div", { class: "slot" });
    readonly root: HTMLElement;

    constructor(id: string, changed: () => void) {
        this.field = field(ZONE_WORDS.search, ZONE_WORDS.placeholder, id);
        const { input, box } = this.field;
        input.type = "search";
        input.inputMode = "text";
        box.append(icon(ICONS.search));
        input.addEventListener("input", changed);
        this.root = el("div", { class: "zones" }, this.field.root, this.list);
        this.root.addEventListener("keydown", (e) => {
            // Enter clicks the first result, so it takes the same path as a click.
            if (e.target === input && e.key === "Enter") {
                e.preventDefault();
                this.#first()?.click();
            } else this.#arrow(e);
        });
    }

    get text(): string {
        return this.field.input.value;
    }

    /** Empties the search, as the zone list opens. */
    clear(): void {
        this.field.input.value = "";
    }

    #options(): HTMLElement[] {
        return [...this.list.querySelectorAll<HTMLElement>(".zone-option")];
    }

    /** The first result, or the zone in use before a search or when nothing matches. */
    #first(): HTMLElement | null {
        return (
            this.list.querySelector(".zone-option[data-result]") ??
            this.list.querySelector(".zone-option")
        );
    }

    /** Up and down move between the field and the options. */
    #arrow(e: KeyboardEvent): void {
        const step = STEPS.get(e.key);
        if (step === undefined) return;
        e.preventDefault();
        const options = this.#options();
        const at = e.target instanceof HTMLElement ? options.indexOf(e.target) : -1;
        if (at === -1) {
            if (step === 1) this.#first()?.focus();
            return;
        }
        (options[at + step] ?? (at + step < 0 ? this.field.input : null))?.focus();
    }
}
