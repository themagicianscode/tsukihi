import {
    nextPicker,
    parseDate,
    parseTypedTime,
    textDirection,
    type DateConstraints,
    type PickerConfig,
    type PickerEvent,
    type PickerState,
} from "../core/index.ts";
import { el } from "./dom.ts";
import { gridKey } from "./keys.ts";
import { timeMessage } from "./messages.ts";
import { dayOf, focusKey, showMessage, type FieldParts } from "./parts.ts";
import { buildDom, type PickerHandlers } from "./picker-dom.ts";
import { fieldTexts, timeText } from "./picker-text.ts";
import { fillFrame, panelFrame, panelParts, type PanelFrame } from "./render.ts";
import { ATTRIBUTES, configOf, readSettings, stateOf, type Settings } from "./settings.ts";
import { pickerCss } from "./styles.ts";
import { tokensCss } from "./tokens.ts";
import { typedContextOf, typedFor, type TypedResult } from "./typed-input.ts";
import { valueText } from "./value.ts";

// <koyomi-picker>: the reducer from the core, drawn with the Paper parts.
// Every user action becomes a PickerEvent. nextPicker returns the new state,
// and sync() makes the fields, the panel and the form value match it.

let ids = 0;

export class KoyomiPicker extends HTMLElement {
    static readonly formAssociated = true;
    static readonly observedAttributes: readonly string[] = ATTRIBUTES;

    readonly #internals = this.attachInternals();
    readonly #root = this.attachShadow({ mode: "open", delegatesFocus: true });
    readonly #id = `koyomi-${(ids += 1)}`;
    readonly #panel = el("div", { class: "panel", popover: "auto", role: "dialog" });
    #settings: Settings = readSettings(this);
    #state: PickerState = stateOf(this.#settings, "");
    #fields: readonly FieldParts[] = [];
    #time: FieldParts | null = null;
    #frame: PanelFrame = panelFrame(null);
    #disabled: DateConstraints["disabled"];
    /** Whether the value changed since the value attribute set it. */
    #dirty = false;

    constructor() {
        super();
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(tokensCss + pickerCss);
        this.#root.adoptedStyleSheets = [sheet];
        this.#panel.addEventListener("click", (e) => this.#onPanelClick(e));
        this.#panel.addEventListener("pointerover", (e) => this.#onHover(e));
        this.#panel.addEventListener("keydown", (e) => this.#onPanelKey(e));
        this.#panel.addEventListener("focusin", (e) => this.#onPanelFocus(e));
        this.#panel.addEventListener("beforetoggle", (e) => {
            if (e.newState === "open" && this.#state.view === null)
                this.#dispatch({ type: "OPEN" });
        });
        this.#panel.addEventListener("toggle", (e) => this.#onToggle(e));
    }

    connectedCallback(): void {
        if (this.#fields.length === 0) this.#build();
    }

    attributeChangedCallback(name: string): void {
        // Like an input, the value attribute only sets the value until the user or a script changes it.
        if (this.isConnected && !(name === "value" && this.#dirty)) this.#build();
    }

    /** The committed value as text: `2026-12-24`, `2026-12-24/2026-12-28` or `2026-12-24T18:00[Europe/Warsaw]`. */
    get value(): string {
        return valueText(this.#state);
    }

    set value(text: string) {
        this.#dirty = true;
        this.#replace(stateOf(this.#settings, text));
    }

    /** Days that can't be picked: a set of ISO dates or a function. */
    get disabledDates(): DateConstraints["disabled"] {
        return this.#disabled;
    }

    set disabledDates(disabled: DateConstraints["disabled"]) {
        this.#disabled = disabled;
        this.#render();
    }

    formResetCallback(): void {
        this.#dirty = false;
        this.#replace(stateOf(this.#settings, this.getAttribute("value") ?? ""));
    }

    formDisabledCallback(disabled: boolean): void {
        if (disabled && this.#panel.matches(":popover-open")) this.#panel.hidePopover();
        for (const control of this.#root.querySelectorAll("input, button")) {
            control.toggleAttribute("disabled", disabled);
        }
    }

    #config(): PickerConfig {
        return configOf(this.#settings, this.#disabled);
    }

    /** Builds the nodes from the attributes. A changed value survives in the same mode. */
    #build(): void {
        const before = this.#state.mode;
        const kept = this.#dirty ? valueText(this.#state) : (this.getAttribute("value") ?? "");
        this.#settings = readSettings(this);
        const dom = buildDom(this.#id, this.#settings, this.#panel, this.#handlers);
        this.#fields = dom.fields;
        this.#time = dom.time;
        this.#frame = dom.frame;
        this.#root.replaceChildren(dom.row, this.#panel);
        if (this.dir === "") this.dir = textDirection(this.#settings.locale);
        const same = before === this.#settings.mode;
        this.#replace(stateOf(this.#settings, same ? kept : (this.getAttribute("value") ?? "")));
    }

    readonly #handlers: PickerHandlers = {
        typed: (i) => this.#onTyped(i),
        fieldKey: (e) => this.#onFieldKey(e),
        timeTyped: () => this.#onTimeTyped(),
        timeKey: (e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (this.#onTimeTyped()) this.#dispatch({ type: "DONE" });
        },
    };

    /** Sets the state from outside the reducer: attributes, `value`, a reset or a typed clear. */
    #replace(state: PickerState, quiet = true): void {
        const before = this.#state;
        this.#state = state;
        this.#sync(before, quiet);
    }

    #dispatch(event: PickerEvent): void {
        const before = this.#state;
        this.#state = nextPicker(before, event, this.#config());
        this.#dirty ||= valueText(before) !== valueText(this.#state);
        if (this.#state !== before) this.#sync(before, false);
    }

    /** Makes the form value, the fields and the panel match the state. */
    #sync(before: PickerState, quiet: boolean): void {
        const changed = valueText(before) !== valueText(this.#state);
        if (changed || quiet) this.#showCommitted();
        if (changed && !quiet) this.dispatchEvent(new Event("change", { bubbles: true }));
        if (this.#state.view === null) {
            if (this.#panel.matches(":popover-open")) this.#panel.hidePopover();
            return;
        }
        if (before.view === null || timeOf(before) !== timeOf(this.#state)) this.#fillTime();
        this.#render();
    }

    #showCommitted(): void {
        const texts = fieldTexts(this.#state, this.#settings.locale);
        this.#fields.forEach((f, i) => {
            f.input.value = texts[i] ?? "";
            showMessage(f, null);
        });
        const text = valueText(this.#state);
        this.#internals.setFormValue(text === "" ? null : text);
    }

    #fillTime(): void {
        if (this.#time === null || this.#state.mode !== "datetime") return;
        const time = this.#state.view?.time;
        this.#time.input.value = time ? timeText(time, this.#settings.locale) : "";
        showMessage(this.#time, null);
    }

    /** Swaps in the panel parts for the current state. The time field stays in place. */
    #render(): void {
        const parts = panelParts(this.#state, {
            config: this.#config(),
            locale: this.#settings.locale,
            titleId: `${this.#id}-title`,
        });
        if (parts === null) return;
        const focused = focusKey(this.#root.activeElement);
        fillFrame(this.#frame, parts);
        if (focused === null) return;
        const again = this.#panel.querySelector(focused);
        if (again instanceof HTMLElement) again.focus();
    }

    #focusDay(): void {
        const day = this.#panel.querySelector(".day[tabindex='0']");
        if (day instanceof HTMLElement) day.focus();
    }

    #onToggle(e: ToggleEvent): void {
        if (e.newState === "open") this.#focusDay();
        else if (this.#state.view !== null) this.#dispatch({ type: "CANCEL" });
    }

    #onPanelClick(e: Event): void {
        const target = e.target instanceof Element ? e.target.closest("button") : null;
        const { date, move, action } = target?.dataset ?? {};
        if (date !== undefined) this.#pickDay(date);
        else if (move === "month-prev" || move === "month-next")
            this.#dispatch({ type: "MOVE", move });
        else if (action === "CLEAR" || action === "DONE") this.#dispatch({ type: action });
    }

    #pickDay(text: string): void {
        const day = parseDate(text);
        if (day !== null) this.#dispatch({ type: "PICK", day });
    }

    #onHover(e: PointerEvent): void {
        const day = dayOf(e.target);
        if (day !== null && this.#state.mode === "range") this.#dispatch({ type: "HOVER", day });
    }

    #onPanelKey(e: KeyboardEvent): void {
        if (!(e.target instanceof HTMLElement) || !e.target.classList.contains("day")) return;
        const view = this.#state.view;
        if (view === null) return;
        const event = gridKey(e, view.focus, this.matches(":dir(rtl)") ? "rtl" : "ltr");
        if (event === null) return;
        e.preventDefault();
        this.#dispatch(event);
    }

    #onPanelFocus(e: FocusEvent): void {
        if (this.#state.mode !== "datetime" || this.#state.view === null) return;
        const panel = panelOf(e.target, this.#time?.input ?? null);
        if (panel !== null && this.#state.view.panel !== panel)
            this.#dispatch({ type: "PANEL", panel });
    }

    #onFieldKey(e: KeyboardEvent): void {
        if (e.altKey && e.key === "ArrowDown" && this.#state.view === null) {
            e.preventDefault();
            this.#panel.showPopover();
        }
    }

    #onTyped(index: number): void {
        const context = typedContextOf(this.#settings, this.#config().constraints);
        const texts = this.#fields.map((f) => f.input.value);
        const result = typedFor(this.#state, texts, context);
        this.#apply(result, index);
    }

    #apply(result: TypedResult, index: number): void {
        this.#fields.forEach((f) => showMessage(f, null));
        if (result.kind === "event") this.#dispatch(result.event);
        else if (result.kind === "clear") this.#clear();
        else if (result.kind === "message") {
            const target = this.#fields[result.field] ?? this.#fields[index];
            if (target !== undefined) showMessage(target, result.text);
        }
    }

    /** Empties the value: CLEAR while open, a fresh picker while closed. */
    #clear(): void {
        if (this.#state.view !== null) this.#dispatch({ type: "CLEAR" });
        else {
            this.#dirty = true;
            this.#replace(stateOf(this.#settings, ""), false);
        }
    }

    /** Sends the typed time. Returns whether it parsed. */
    #onTimeTyped(): boolean {
        if (this.#time === null) return false;
        const typed = parseTypedTime(this.#time.input.value, this.#settings.words);
        showMessage(this.#time, typed.ok ? null : timeMessage(typed.problem));
        if (typed.ok) this.#dispatch({ type: "TIME", time: typed.value });
        return typed.ok;
    }
}

/**
 * The date-time panel that `target` belongs to. Focus on a button (Done, the
 * month arrows) changes no panel, so a click doesn't re-render under it.
 */
function panelOf(
    target: EventTarget | null,
    time: HTMLInputElement | null,
): "grid" | "time" | null {
    if (target !== null && target === time) return "time";
    return target instanceof HTMLElement && target.classList.contains("day") ? "grid" : null;
}

/** The time an open date-time picker shows, to know when the time field needs new text. */
function timeOf(state: PickerState): string | null {
    return state.mode === "datetime" ? (state.view?.time ?? null) : null;
}
