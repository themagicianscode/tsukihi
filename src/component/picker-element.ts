import {
    nextPicker,
    parseTypedTime,
    textDirection,
    type DateConstraints,
    type PickerConfig,
    type PickerEvent,
    type PickerState,
} from "../core/index.ts";
import { el } from "./dom.ts";
import { timeMessage } from "./messages.ts";
import { focusKey, showMessage, type FieldParts } from "./parts.ts";
import { buildDom, type PickerHandlers } from "./picker-dom.ts";
import * as on from "./panel-events.ts";
import { fieldTexts, timeText } from "./picker-text.ts";
import { fillFrame, panelFrame, panelParts, type PanelFrame } from "./render.ts";
import { ATTRIBUTES, configOf, readSettings, stateOf, type Settings } from "./settings.ts";
import { pickerCss } from "./styles.ts";
import { tokensCss } from "./tokens.ts";
import { typedContextOf, typedFor, type TypedResult } from "./typed-input.ts";
import { valueText } from "./value.ts";
import { WheelControl } from "./wheel-control.ts";
import type { ZoneSearch } from "./zone-search.ts";

// <tsukihi-picker>: the reducer from the core, drawn with the Paper parts.
// Every user action becomes a PickerEvent. nextPicker returns the new state,
// and sync() makes the fields, the panel and the form value match it.

let ids = 0;

export class TsukihiPicker extends HTMLElement {
    static readonly formAssociated = true;
    static readonly observedAttributes: readonly string[] = ATTRIBUTES;

    readonly #internals = this.attachInternals();
    readonly #root = this.attachShadow({ mode: "open", delegatesFocus: true });
    readonly #id = `tsukihi-${(ids += 1)}`;
    readonly #panel = el("div", { class: "panel", popover: "auto", role: "dialog" });
    #settings: Settings = readSettings(this);
    #state: PickerState = stateOf(this.#settings, "");
    #fields: readonly FieldParts[] = [];
    #time: FieldParts | null = null;
    #search: ZoneSearch | null = null;
    #frame: PanelFrame = panelFrame(null, null);
    #disabled: DateConstraints["disabled"];
    /** Whether a disabled fieldset or form disables the element. */
    #formDisabled = false;
    /** Whether the value changed since the value attribute set it. */
    #dirty = false;
    /** Attributes changed while detached. */
    #stale = false;
    /** The dir set from the locale, not by the page. */
    #autoDir = "";
    /** Untouched time text keeps the exact time (seconds too). */
    #timeShown = "";
    readonly #wheel = new WheelControl(this.#panel, () => this.#state, {
        dispatch: (event) => this.#dispatch(event),
        render: () => this.#render(),
    });

    constructor() {
        super();
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(tokensCss + pickerCss);
        this.#root.adoptedStyleSheets = [sheet];
        this.#panel.addEventListener("click", (e) => this.#onPanelClick(e));
        this.#panel.addEventListener("pointerover", (e) =>
            this.#send(on.hoverEvent(e.target, this.#state)),
        );
        this.#panel.addEventListener("keydown", (e) =>
            this.#send(on.keyEvent(e, this.#state, this.matches(":dir(rtl)"))),
        );
        this.#panel.addEventListener("focusin", (e) =>
            this.#send(on.focusEvent(e.target, this.#state, this.#time?.input ?? null)),
        );
        this.#panel.addEventListener("beforetoggle", (e) => {
            if (e.newState === "open" && this.#state.view === null)
                this.#dispatch({ type: "OPEN" });
        });
        this.#panel.addEventListener("toggle", (e) => this.#onToggle(e));
    }

    connectedCallback(): void {
        if (this.#fields.length === 0 || this.#stale) this.#build();
    }

    attributeChangedCallback(name: string): void {
        // Like an input, the value attribute only sets the value until the user or a script changes it.
        if (name === "value" && this.#dirty) return;
        if (this.isConnected) this.#build();
        else this.#stale = this.#fields.length > 0;
    }

    /** The committed value as text: `2026-12-24`, `2026-12-24/2026-12-28` or `2026-12-24T18:00[Europe/Warsaw]`. */
    get value(): string {
        return valueText(this.#state);
    }

    set value(text: string) {
        // Attribute changes aren't built while detached, so read the mode now.
        if (!this.isConnected) this.#settings = readSettings(this);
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
        this.#formDisabled = disabled;
        if (disabled && this.#panel.matches(":popover-open")) this.#panel.hidePopover();
        on.disableControls(this.#root, disabled);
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
        this.#search = dom.search;
        this.#frame = dom.frame;
        this.#root.replaceChildren(dom.row, this.#panel);
        on.disableControls(this.#root, this.#formDisabled);
        this.#stale = false;
        if (this.dir === "" || this.dir === this.#autoDir) {
            this.#autoDir = textDirection(this.#settings.locale);
            this.dir = this.#autoDir;
        }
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
        zoneSearched: () => this.#render(),
    };

    /** Sets the state from outside the reducer: attributes, `value`, a reset or a typed clear. */
    #replace(state: PickerState, quiet = true): void {
        const before = this.#state;
        this.#state = state;
        this.#sync(before, quiet);
    }

    #send(event: PickerEvent | null): void {
        if (event !== null) this.#dispatch(event);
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
        if (before.view === null || on.timeOf(before) !== on.timeOf(this.#state)) this.#fillTime();
        const step = on.zoneStep(before, this.#state);
        if (step === "enter") this.#search?.clear();
        this.#render();
        on.zoneFocus(step, this.#panel, this.#search);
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
        this.#timeShown = time ? timeText(time, this.#settings.locale) : "";
        this.#time.input.value = this.#timeShown;
        showMessage(this.#time, null);
    }

    /** Swaps in the panel parts for the current state. The time field stays in place. */
    #render(): void {
        const parts = panelParts(this.#state, {
            config: this.#config(),
            locale: this.#settings.locale,
            titleId: `${this.#id}-title`,
            zoneSearch: this.#search?.text ?? "",
            rtl: this.matches(":dir(rtl)"),
            wheel: this.#wheel.open,
        });
        if (parts === null) return;
        const focused = focusKey(this.#root.activeElement);
        fillFrame(this.#frame, parts);
        this.#wheel.centre();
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
        // WebKit does not focus a button on a mouse click. Without focus, #render has nothing to restore.
        const button = e.target instanceof Element ? e.target.closest("button") : null;
        if (button !== null && this.#root.activeElement !== button) button.focus();
        const events = on.clickEvents(e.target, this.#state);
        // Done with time text that doesn't parse shows the time's message instead,
        // so it leaves the zone list, which hides the time field.
        if (events.some((event) => event.type === "DONE") && !this.#timeReady()) {
            this.#dispatch({ type: "PANEL", panel: "time" });
            return;
        }
        for (const event of events) this.#dispatch(event);
    }

    /** Whether the time field is empty or holds a time that parses (and was sent). */
    #timeReady(): boolean {
        return this.#time === null || this.#time.input.value.trim() === "" || this.#onTimeTyped();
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
        else if (result.kind === "clear") {
            // An emptied field is a user edit even when the value was already empty.
            this.#dirty = true;
            this.#dispatch({ type: "CLEAR" });
        } else if (result.kind === "message") {
            const target = this.#fields[result.field] ?? this.#fields[index];
            if (target !== undefined) showMessage(target, result.text);
        }
    }

    /** Sends the typed time. Returns whether it parsed. */
    #onTimeTyped(): boolean {
        if (this.#time === null) return false;
        if (this.#time.input.value === this.#timeShown && this.#timeShown !== "") return true;
        const typed = parseTypedTime(this.#time.input.value, this.#settings.words);
        showMessage(this.#time, typed.ok ? null : timeMessage(typed.problem));
        if (typed.ok) this.#dispatch({ type: "TIME", time: typed.value });
        return typed.ok;
    }
}
