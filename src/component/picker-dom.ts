import { el } from "./dom.ts";
import { placeholderOf } from "./messages.ts";
import { field, iconButton, timeField, type FieldParts } from "./parts.ts";
import { panelFrame, type PanelFrame } from "./render.ts";
import { ZoneSearch } from "./zone-search.ts";
import type { Settings } from "./settings.ts";

// The element's fixed nodes for its settings: the fields, the trigger, the
// time field and the panel frame. The element wires their events.

export interface PickerDom {
    readonly fields: readonly FieldParts[];
    readonly time: FieldParts | null;
    /** The zone search, only with the zone selector on. */
    readonly search: ZoneSearch | null;
    readonly frame: PanelFrame;
    /** The row of fields: the popover's anchor. */
    readonly row: HTMLElement;
}

/** What the element does when the fixed nodes fire. */
export interface PickerHandlers {
    readonly typed: (index: number) => void;
    readonly fieldKey: (e: KeyboardEvent) => void;
    readonly timeTyped: () => void;
    readonly timeKey: (e: KeyboardEvent) => void;
    readonly zoneSearched: () => void;
}

/** Builds the nodes for `settings` and puts the frame into `panel`. */
export function buildDom(
    id: string,
    settings: Settings,
    panel: HTMLElement,
    on: PickerHandlers,
): PickerDom {
    const { labels, mode } = settings;
    const pattern = placeholderOf(settings.pattern);
    const placeholder = mode === "datetime" ? `${pattern}, HH:MM` : pattern;
    const fields = labels.map((label, i) => field(label, placeholder, `${id}-field-${i}`));
    fields.forEach((f, i) => {
        f.input.addEventListener("change", () => on.typed(i));
        f.input.addEventListener("keydown", on.fieldKey);
    });
    const trigger = iconButton("calendar", "Open calendar");
    trigger.popoverTargetElement = panel;
    fields.at(-1)?.box.append(trigger);
    const time = mode === "datetime" ? timeField("Time", `${id}-time`) : null;
    time?.input.addEventListener("change", on.timeTyped);
    time?.input.addEventListener("keydown", on.timeKey);
    const search =
        mode === "datetime" && settings.zoneSelector
            ? new ZoneSearch(`${id}-zones`, on.zoneSearched)
            : null;
    const frame = panelFrame(time?.root ?? null, search);
    panel.replaceChildren(...frame.nodes);
    panel.setAttribute("aria-labelledby", `${id}-title`);
    return {
        fields,
        time,
        search,
        frame,
        row: el("div", { class: "fields" }, ...fields.map((f) => f.root)),
    };
}
