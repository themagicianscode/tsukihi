// The picker's look, from the Paper components. Every colour, size and
// radius is a --tsukihi-* token from tokens.ts, so a page can restyle it.
// Shadows mix the ink token, as Paper has no shadow token yet.

const shadow = (y: number, blur: number, amount: number) =>
    `0 ${y}px ${blur}px color-mix(in oklch, var(--tsukihi-color-ink) ${amount}%, transparent)`;

/**
 * The month and year wheel (Paper: MonthYearWheel, WheelColumn). Each column
 * scroll-snaps rows to the band. A view timeline per row turns the column
 * into a drum: rows tilt, shrink towards the middle and fade as they leave
 * the band. Without scroll-driven animations the rows stay flat.
 */
const wheelCss = `
.wheel { position: relative; display: flex; justify-content: center; height: calc(7 * var(--tsukihi-spacing-cell)); }
.wheel::before {
    content: ""; position: absolute; inset-inline: 0; top: calc(50% - var(--tsukihi-spacing-cell) / 2);
    height: var(--tsukihi-spacing-cell); background: var(--tsukihi-color-subtle);
    border-radius: var(--tsukihi-radius-control); corner-shape: squircle;
}
.wheel-column {
    position: relative; min-width: 0; height: 100%; overflow: hidden auto; overscroll-behavior: contain;
    padding: calc(3 * var(--tsukihi-spacing-cell)) var(--tsukihi-spacing-6);
    scroll-snap-type: y mandatory; scrollbar-width: none; border-radius: var(--tsukihi-radius-control);
}
.wheel-column::-webkit-scrollbar { display: none; }
.wheel-row {
    display: flex; align-items: center; height: var(--tsukihi-spacing-cell); scroll-snap-align: center;
    font-size: var(--tsukihi-text-time); white-space: nowrap; cursor: pointer;
}
.wheel-year .wheel-row { justify-content: center; }
/* Far rows drift towards the wheel's middle, as on one drum: --lean is that side. */
.wheel-column:first-child, :dir(rtl) .wheel-column:last-child { --lean: 1; }
.wheel-column:last-child, :dir(rtl) .wheel-column:first-child { --lean: -1; }
/* The label turns, not the row: WebKit snaps to a row's transformed box. */
@supports (animation-timeline: view()) {
    .wheel-row > span { animation: tsukihi-drum linear both; animation-timeline: view(); }
}
/*
 * Each label sits on a cylinder of radius 126px: the keyframes move it to
 * where the drum would show it, then tilt it away under a close camera, so
 * far rows taper. Each label gets its own perspective(), centred on its
 * text, because WebKit drops a scroller's perspective property and an
 * off-centre vanishing point shears the text.
 */
@keyframes tsukihi-drum {
    0% { opacity: 0; translate: calc(var(--lean) * 21px) -52px; transform: perspective(160px) translateZ(-33px) rotateX(-80deg); }
    12.5% { opacity: 0.16; translate: calc(var(--lean) * 13px) -23px; transform: perspective(160px) translateZ(-20px) rotateX(-60deg); }
    25% { opacity: 0.3; translate: calc(var(--lean) * 6px) -7px; transform: perspective(160px) translateZ(-9px) rotateX(-40deg); }
    37.5% { opacity: 0.5; translate: calc(var(--lean) * 2px) -1px; transform: perspective(160px) translateZ(-2px) rotateX(-20deg); }
    50% { opacity: 1; translate: 0 0; transform: perspective(160px) translateZ(0) rotateX(0deg); }
    62.5% { opacity: 0.5; translate: calc(var(--lean) * 2px) 1px; transform: perspective(160px) translateZ(-2px) rotateX(20deg); }
    75% { opacity: 0.3; translate: calc(var(--lean) * 6px) 7px; transform: perspective(160px) translateZ(-9px) rotateX(40deg); }
    87.5% { opacity: 0.16; translate: calc(var(--lean) * 13px) 23px; transform: perspective(160px) translateZ(-20px) rotateX(60deg); }
    100% { opacity: 0; translate: calc(var(--lean) * 21px) 52px; transform: perspective(160px) translateZ(-33px) rotateX(80deg); }
}
`;

export const pickerCss: string = `
:host {
    display: inline-block;
    max-width: 100%;
    anchor-scope: --tsukihi-fields;
    color: var(--tsukihi-color-ink);
    font-variant-numeric: tabular-nums;
}
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
/* Squircle corners, as in Paper. Browsers without corner-shape keep plain rounded corners.
   Day circles stay round: a squircle ring is thicker at its corners. */
.box, .icon-button, .panel, .zone-option, .button { corner-shape: squircle; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
svg { fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }

.fields { display: flex; gap: var(--tsukihi-spacing-2); anchor-name: --tsukihi-fields; }
.field { display: flex; flex-direction: column; gap: 6px; min-width: 0; width: 260px; flex: 0 1 auto; }
.field label { font-size: var(--tsukihi-text-small); line-height: 20px; font-weight: var(--tsukihi-font-weight-medium); }
.box {
    display: flex; align-items: center; height: 48px;
    padding-inline: 14px 2px;
    background: var(--tsukihi-color-surface);
    border: 1.5px solid var(--tsukihi-color-hairline);
    border-radius: var(--tsukihi-radius-control);
}
.box:focus-within { border-color: var(--tsukihi-color-ink); box-shadow: 0 0 0 3px var(--tsukihi-color-accent-soft); }
.input {
    flex: 1; width: 0; min-width: 0; border: 0; outline: 0; background: none; color: inherit;
    font: inherit; font-variant-numeric: tabular-nums;
    /* 16px or more, so iOS Safari doesn't zoom on focus. */
    font-size: max(var(--tsukihi-text-body), 16px, 1em);
    line-height: var(--tsukihi-leading-body);
}
.input::placeholder { color: var(--tsukihi-color-muted); }
/* The box draws the focus ring, and the search clear button isn't in the design. */
.input:focus-visible { outline: 0; }
.input::-webkit-search-cancel-button { appearance: none; }
.field[data-invalid] .box { border-color: var(--tsukihi-color-danger); }
.message { font-size: var(--tsukihi-text-small); line-height: 20px; color: var(--tsukihi-color-muted); }
.message:empty { display: none; }
[data-invalid] > .message, .problem { color: var(--tsukihi-color-danger); font-weight: var(--tsukihi-font-weight-medium); }

.icon-button {
    width: var(--tsukihi-spacing-cell); height: var(--tsukihi-spacing-cell); flex-shrink: 0;
    display: grid; place-items: center; border-radius: var(--tsukihi-radius-cell);
}
.icon-button:hover { background: var(--tsukihi-color-subtle); }
:focus-visible { outline: 2px solid var(--tsukihi-color-ink); outline-offset: 2px; }
:dir(rtl) .month-nav svg { transform: scaleX(-1); }

.panel {
    position: fixed; position-anchor: --tsukihi-fields; inset: auto;
    top: anchor(bottom); inset-inline-start: anchor(start); margin: var(--tsukihi-spacing-2) 0 0;
    position-try-fallbacks: flip-block, flip-inline;
    width: 340px; padding: var(--tsukihi-spacing-4);
    display: none; flex-direction: column; gap: var(--tsukihi-spacing-4);
    color: inherit; background: var(--tsukihi-color-surface);
    border: 1px solid var(--tsukihi-color-hairline); border-radius: var(--tsukihi-radius-popover);
    box-shadow: ${shadow(12, 32, 12)}, ${shadow(2, 6, 6)};
}
.panel:popover-open { display: flex; }
.slot { display: contents; }
.problem:empty { display: none; }
.problem { margin: 0; font-size: var(--tsukihi-text-small); }
.body { display: flex; flex-direction: column; gap: var(--tsukihi-spacing-3); }

.header { display: flex; align-items: center; justify-content: space-between; height: var(--tsukihi-spacing-cell); }
.title {
    margin: 0; font-size: var(--tsukihi-text-title); line-height: var(--tsukihi-leading-title);
    letter-spacing: var(--tsukihi-tracking-tight); font-weight: var(--tsukihi-font-weight-bold);
}
.title-year { font-weight: var(--tsukihi-font-weight-regular); color: var(--tsukihi-color-muted); }
.title-button { display: inline-flex; align-items: baseline; gap: var(--tsukihi-spacing-2); letter-spacing: inherit; white-space: nowrap; }
.title-button svg { align-self: center; flex-shrink: 0; }
.title-button[aria-expanded="true"] svg { transform: rotate(180deg); }
${wheelCss}
.month-nav { display: flex; }

.grid { border-collapse: separate; border-spacing: 0 var(--tsukihi-spacing-1); width: 100%; table-layout: fixed; }
.grid th {
    height: 32px; padding: 0; text-align: center; text-transform: uppercase;
    font-size: var(--tsukihi-text-label); line-height: var(--tsukihi-leading-label);
    font-weight: var(--tsukihi-font-weight-semibold); letter-spacing: var(--tsukihi-tracking-label);
    color: var(--tsukihi-color-muted);
}
.cell { position: relative; padding: 0; text-align: center; height: var(--tsukihi-spacing-cell); }
.day {
    position: relative;
    width: var(--tsukihi-spacing-cell); height: var(--tsukihi-spacing-cell);
    border: 0; border-radius: var(--tsukihi-radius-full);
    font-size: var(--tsukihi-text-body); line-height: var(--tsukihi-leading-body);
    font-weight: var(--tsukihi-font-weight-medium);
}
.day:hover { background: var(--tsukihi-color-subtle); }
.day[aria-current="date"] { box-shadow: inset 0 0 0 1.5px var(--tsukihi-color-ink); }
[data-look="outside"] .day, [data-look="disabled"] .day { color: var(--tsukihi-color-muted); }
[data-look="disabled"] .day { text-decoration: line-through; cursor: default; }
/* The band behind the circles: half a cell at range ends, a round cap at week edges. */
.cell::before {
    position: absolute; inset-block: 0; inset-inline: 0;
    background: var(--tsukihi-color-accent-soft);
}
.cell:is([data-look="in-range"], [data-look="preview"], [data-look$="-start"], [data-look$="-end"])::before { content: ""; }
.cell:first-child::before {
    inset-inline-start: calc(50% - var(--tsukihi-spacing-cell) / 2);
    border-start-start-radius: var(--tsukihi-radius-full); border-end-start-radius: var(--tsukihi-radius-full);
}
.cell:last-child::before {
    inset-inline-end: calc(50% - var(--tsukihi-spacing-cell) / 2);
    border-start-end-radius: var(--tsukihi-radius-full); border-end-end-radius: var(--tsukihi-radius-full);
}
.cell[data-look$="-start"]::before { inset-inline-start: 50%; }
.cell[data-look$="-end"]::before { inset-inline-end: 50%; }
[data-look="selected"] .day, [data-look^="range-"] .day {
    background: var(--tsukihi-color-accent); color: var(--tsukihi-color-on-accent);
    font-weight: var(--tsukihi-font-weight-bold);
}
[data-look="selected"] .day[aria-current="date"], [data-look^="range-"] .day[aria-current="date"] { box-shadow: inset 0 0 0 1.5px var(--tsukihi-color-on-accent); }
[data-look^="preview-"] .day { background: var(--tsukihi-color-accent-tint); }

.time-row { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--tsukihi-spacing-3); padding-top: var(--tsukihi-spacing-3); border-top: 1px solid var(--tsukihi-color-hairline); }
.time-field { flex: 0 0 auto; width: 120px; }
.time-field label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.time-field .input { font-size: max(var(--tsukihi-text-time), 16px); font-weight: var(--tsukihi-font-weight-semibold); }
.time-field .box { padding-inline: 10px; }
.zone { display: flex; flex-direction: column; justify-content: center; align-items: flex-end; gap: 2px; min-width: 0; }
/* As tall as the time box, so a message under the time field doesn't move the zone or the globe. */
.time-row > .zone, .time-row > .zone-label { min-height: 48px; }
.zone-city-row { display: flex; align-items: baseline; gap: 6px; white-space: nowrap; }
.zone-city { font-weight: var(--tsukihi-font-weight-semibold); }
.zone-offset { font-size: var(--tsukihi-text-small); font-weight: var(--tsukihi-font-weight-medium); }
.zone-id { font-size: var(--tsukihi-text-small); color: var(--tsukihi-color-muted); white-space: nowrap; }

.zone-label { display: flex; align-items: center; gap: var(--tsukihi-spacing-1); min-width: 0; }
.body:not([data-zones]) > .zones, .body[data-zones] > .grid-slot, .body[data-zones] > .time-row { display: none; }
.zones { display: flex; flex-direction: column; gap: var(--tsukihi-spacing-3); }
.zones .field { width: auto; }
.zones .box { padding-inline-end: var(--tsukihi-spacing-3); color: var(--tsukihi-color-muted); }
.zones .input { color: var(--tsukihi-color-ink); }
.zone-header { justify-content: flex-start; gap: var(--tsukihi-spacing-2); }
.zone-title { margin: 0; font-size: var(--tsukihi-text-time); line-height: var(--tsukihi-leading-body); font-weight: var(--tsukihi-font-weight-semibold); }
:dir(rtl) .back svg { transform: scaleX(-1); }
.zone-list { display: flex; flex-direction: column; max-height: 300px; overflow-y: auto; }
.zone-section {
    margin: 0; padding: var(--tsukihi-spacing-3) 0 var(--tsukihi-spacing-1);
    font-size: var(--tsukihi-text-label); line-height: var(--tsukihi-leading-label);
    font-weight: var(--tsukihi-font-weight-semibold); letter-spacing: var(--tsukihi-tracking-label);
    text-transform: uppercase; color: var(--tsukihi-color-muted);
}
.zone-section:first-child { padding-top: var(--tsukihi-spacing-1); }
.zone-option {
    display: flex; align-items: center; gap: var(--tsukihi-spacing-3); flex-shrink: 0;
    min-height: 52px; padding-inline: var(--tsukihi-spacing-3); border-radius: var(--tsukihi-radius-cell); text-align: start;
}
.zone-option:hover, .zone-option:focus-visible { background: var(--tsukihi-color-subtle); }
.check { display: flex; justify-content: center; width: 16px; flex-shrink: 0; }
.check svg { width: 16px; height: 16px; stroke-width: 2.25; }
.zone-names { display: flex; flex-direction: column; flex-grow: 1; min-width: 0; }
.zone-option .zone-city { font-weight: var(--tsukihi-font-weight-medium); line-height: 22px; }
.zone-option[aria-pressed="true"] .zone-city { font-weight: var(--tsukihi-font-weight-semibold); }
.zone-option .zone-offset { flex-shrink: 0; color: var(--tsukihi-color-muted); }
.summary { display: flex; align-items: baseline; gap: var(--tsukihi-spacing-2); margin: 0; }
.summary-days { font-size: var(--tsukihi-text-time); line-height: 28px; font-weight: var(--tsukihi-font-weight-semibold); }
.summary-note { font-size: var(--tsukihi-text-small); line-height: 18px; color: var(--tsukihi-color-muted); }
.footer { display: flex; align-items: center; justify-content: space-between; gap: var(--tsukihi-spacing-2); padding-top: var(--tsukihi-spacing-3); border-top: 1px solid var(--tsukihi-color-hairline); }
.footer:empty { display: none; }
.button {
    height: var(--tsukihi-spacing-cell); padding-inline: 18px; border-radius: var(--tsukihi-radius-control);
    font-weight: var(--tsukihi-font-weight-semibold); line-height: var(--tsukihi-leading-body);
}
.button.primary { background: var(--tsukihi-color-ink); color: var(--tsukihi-color-surface); }

@media (max-width: 480px) {
    .panel {
        inset: auto 0 0 0; margin: 0; width: 100%;
        padding: var(--tsukihi-spacing-2) var(--tsukihi-spacing-4) 34px;
        border: 0; border-radius: var(--tsukihi-radius-sheet) var(--tsukihi-radius-sheet) 0 0;
        box-shadow: ${shadow(-8, 32, 14)};
    }
    .panel::backdrop { background: var(--tsukihi-color-scrim); }
    .panel::before {
        content: ""; align-self: center; width: 36px; height: 5px; border-radius: 3px;
        background: var(--tsukihi-color-hairline);
    }
    .day { width: 100%; max-width: var(--tsukihi-spacing-cell); }
    .footer .button.primary { flex: 1; }
}
`;
