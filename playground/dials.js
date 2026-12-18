// Binds DialKit controls to the pickers' --tsukihi-* tokens, so a person can
// tune the look live. Dev only: nothing in src/ imports DialKit, and the
// package never ships this folder.
import { createDialKit, createDialRoot } from "dialkit/vanilla";

/** Pixel tokens per panel folder, each with its slider bounds. The folder and
 * key make the token name: radius.cell is --tsukihi-radius-cell. */
const PX_TOKENS = {
    radius: { cell: [0, 40], control: [0, 40], popover: [0, 96], sheet: [0, 120] },
    spacing: { cell: [32, 64] },
    text: { body: [12, 24], time: [14, 32], title: [16, 40] },
};

const COLOUR_TOKENS = ["accent", "accent-soft", "ink", "surface"];

// Unregistered custom properties compute to the token text, e.g. "oklch(86% 0.175 88)".
const OKLCH = /^oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)$/;

function token(picker, name) {
    return getComputedStyle(picker).getPropertyValue(`--tsukihi-${name}`).trim();
}

function pxFolder(picker, folder) {
    const entries = Object.entries(PX_TOKENS[folder]).map(([key, [min, max]]) => [
        key,
        [Number.parseFloat(token(picker, `${folder}-${key}`)), min, max, 1],
    ]);
    return Object.fromEntries(entries);
}

function oklchFolder(picker, key) {
    const match = OKLCH.exec(token(picker, `color-${key}`));
    if (match === null) {
        throw new Error(
            `--tsukihi-color-${key} is not oklch(L% C H); add a parser for its format.`,
        );
    }
    const [, lightness, chroma, hue] = match.map(Number);
    return {
        lightness: [lightness, 0, 100, 0.5],
        chroma: [chroma, 0, 0.4, 0.005],
        hue: [hue, 0, 360, 1],
        _collapsed: true,
    };
}

function config(picker) {
    const px = Object.keys(PX_TOKENS).map((folder) => [folder, pxFolder(picker, folder)]);
    const color = COLOUR_TOKENS.map((key) => [key, oklchFolder(picker, key)]);
    return { ...Object.fromEntries(px), color: Object.fromEntries(color) };
}

/** The custom property values that a set of panel values stands for. */
function properties(values) {
    const px = Object.keys(PX_TOKENS).flatMap((folder) =>
        Object.entries(values[folder]).map(([key, value]) => [`${folder}-${key}`, `${value}px`]),
    );
    const colours = Object.entries(values.color).map(([key, { lightness, chroma, hue }]) => [
        `color-${key}`,
        `oklch(${lightness}% ${chroma} ${hue})`,
    ]);
    return [...px, ...colours];
}

// :host sets every token, so a value on a parent element never reaches the
// picker. Each picker needs its own inline value.
function apply(pickers, values) {
    const pairs = properties(values);
    for (const picker of pickers) {
        for (const [name, value] of pairs) {
            picker.style.setProperty(`--tsukihi-${name}`, value);
        }
    }
}

await customElements.whenDefined("tsukihi-picker");
const pickers = [...document.querySelectorAll("tsukihi-picker")];
createDialRoot({ theme: "system" });
createDialKit("Tsukihi tokens", config(pickers[0])).subscribe((values) => apply(pickers, values));
