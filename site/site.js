// The landing page: each group of pills changes one setting of the demo picker,
// and the code block under it shows the markup for the new setting.

/** Field labels per locale, so a mirrored or Japanese picker is not labelled in English. */
const LABELS = {
    "en-GB": { single: "Delivery day", start: "Arrival", end: "Departure", datetime: "Starts" },
    "ar-EG": { single: "يوم التسليم", start: "الوصول", end: "المغادرة", datetime: "يبدأ" },
    "ja-JP": { single: "配達日", start: "到着", end: "出発", datetime: "開始" },
    "pl-PL": { single: "Dzień dostawy", start: "Przyjazd", end: "Wyjazd", datetime: "Początek" },
};

const SUBMITS = {
    single: "2026-12-24",
    range: "2026-12-24/2026-12-28",
    datetime: "2026-12-24T18:00",
};

/** The form field names the examples use, so copied markup submits its value. */
const NAMES = { single: "day", range: "stay", datetime: "starts" };

const FIXED_ZONE = "Europe/Warsaw";

/** Theme null: the picker follows the system until a Theming pill is pressed. */
const state = { mode: "range", zone: "device", locale: "en-GB", theme: null };
const systemTheme = () => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
const picker = document.getElementById("demo");

/** The demo's attributes for the current state, in the order the code shows them. */
function attributes() {
    const labels = LABELS[state.locale];
    const attrs = [
        ["name", NAMES[state.mode]],
        ["mode", state.mode],
    ];
    if (state.locale !== "en-GB") attrs.push(["locale", state.locale]);
    if (state.mode === "single") attrs.push(["label", labels.single]);
    if (state.mode === "range") attrs.push(["label", labels.start], ["end-label", labels.end]);
    if (state.mode === "datetime") attrs.push(["label", labels.datetime], ...zoneAttributes());
    return attrs;
}

function zoneAttributes() {
    if (state.zone === "device") return [];
    const fixed = [["time-zone", FIXED_ZONE]];
    return state.zone === "selector" ? [...fixed, ["zone-selector", ""]] : fixed;
}

/** The example value the demo would submit, with the zone it would carry. */
function submitted() {
    if (state.mode !== "datetime") return SUBMITS[state.mode];
    const zone =
        state.zone === "device" ? Intl.DateTimeFormat().resolvedOptions().timeZone : FIXED_ZONE;
    return `${SUBMITS.datetime}[${zone}]`;
}

function markup(attrs) {
    const lines = attrs.map(([name, value]) => (value === "" ? name : `${name}="${value}"`));
    return `<tsukihi-picker\n  ${lines.join("\n  ")}>\n</tsukihi-picker>`;
}

// Each snippet forces its theme, so it gives the same look on any system.
const LIGHT_CSS = `tsukihi-picker {
  font-family: "Allo", sans-serif;
  --tsukihi-color-surface: oklch(100% 0 0);
  --tsukihi-color-ink: oklch(19% 0 0);
  --tsukihi-color-muted: oklch(53% 0 0);
  --tsukihi-color-hairline: oklch(92% 0 0);
  --tsukihi-color-subtle: oklch(97% 0 0);
  --tsukihi-color-accent-soft: oklch(96% 0.07 92);
  --tsukihi-color-danger: oklch(58% 0.21 29);
  --tsukihi-color-scrim: oklch(19% 0 0 / 40%);
  color: oklch(19% 0 0);
}`;

const DARK_CSS = `tsukihi-picker {
  font-family: "Allo", sans-serif;
  --tsukihi-color-surface: oklch(17% 0 0);
  --tsukihi-color-ink: oklch(96% 0 0);
  --tsukihi-color-muted: oklch(72% 0 0);
  --tsukihi-color-hairline: oklch(32% 0 0);
  --tsukihi-color-subtle: oklch(24% 0 0);
  --tsukihi-color-accent-soft: oklch(34% 0.07 88);
  --tsukihi-color-danger: oklch(70% 0.19 29);
  --tsukihi-color-scrim: oklch(0% 0 0 / 60%);
  color: oklch(96% 0 0);
}`;

const CODE = {
    mode: () => `${markup(attributes())}\n\n<!-- Submits ${submitted()} -->`,
    zone: () =>
        state.mode === "datetime"
            ? markup(attributes())
            : "<!-- Pick a zone option to switch the demo to date and time. -->",
    locale: () =>
        `${markup(attributes())}\n\n<!-- Without locale, it follows the nearest lang attribute. -->`,
    theme: () => ((state.theme ?? systemTheme()) === "dark" ? DARK_CSS : LIGHT_CSS),
};

const DEMO_ATTRIBUTES = ["mode", "locale", "label", "end-label", "time-zone", "zone-selector"];

// The picker rebuilds on every attribute change, so touch only the ones that differ.
function applyToPicker() {
    const wanted = new Map(attributes());
    for (const name of DEMO_ATTRIBUTES) {
        const value = wanted.get(name) ?? null;
        if (picker.getAttribute(name) === value) continue;
        if (value === null) picker.removeAttribute(name);
        else picker.setAttribute(name, value);
    }
    if (state.theme !== null) picker.dataset.theme = state.theme;
}

/** A zone pill only shows as pressed while the demo is in date-time mode. */
function selectedValue(option) {
    if (option === "zone" && state.mode !== "datetime") return null;
    if (option === "theme") return state.theme ?? systemTheme();
    return state[option];
}

function render() {
    applyToPicker();
    for (const group of document.querySelectorAll("[data-option]")) {
        const selected = selectedValue(group.dataset.option);
        for (const pill of group.querySelectorAll("button")) {
            pill.setAttribute("aria-pressed", String(pill.value === selected));
        }
    }
    for (const code of document.querySelectorAll("[data-code]")) {
        code.textContent = CODE[code.dataset.code]();
    }
}

function choose(option, value) {
    state[option] = value;
    // A zone only exists in date-time mode, so picking one switches the mode.
    if (option === "zone") state.mode = "datetime";
    render();
}

const COPY_ICON =
    '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">' +
    '<rect x="6.5" y="6.5" width="10" height="10" rx="3" stroke="currentColor" stroke-width="1.5"/>' +
    '<path d="M13.5 4.5a1 1 0 0 0-1-1h-7a2 2 0 0 0-2 2v7a1 1 0 0 0 1 1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

function addCopyButton(block) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy";
    button.setAttribute("aria-label", "Copy code");
    button.innerHTML = COPY_ICON;
    button.addEventListener("click", async () => {
        await navigator.clipboard.writeText(block.querySelector("code").textContent);
        button.setAttribute("aria-label", "Copied");
    });
    block.append(button);
}

for (const group of document.querySelectorAll("[data-option]")) {
    group.addEventListener("click", (e) => {
        const pill = e.target.closest("button");
        if (pill) choose(group.dataset.option, pill.value);
    });
}
for (const block of document.querySelectorAll(".code")) addCopyButton(block);
render();
