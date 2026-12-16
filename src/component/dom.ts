// A small builder for elements. Text goes in as textContent only, so data
// never becomes markup.

type Attrs = Readonly<Record<string, string | null | undefined>>;

/** An element with `attrs` set (null and undefined skipped) and `children` appended. */
export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    attrs: Attrs = {},
    ...children: readonly (Node | string)[]
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    setAttrs(node, attrs);
    node.append(...children);
    return node;
}

const SVG = "http://www.w3.org/2000/svg";

/** A 20px stroke icon (24px grid, as in Paper's IconButton), hidden from assistive technology. */
export function icon(path: string): SVGSVGElement {
    const svg = document.createElementNS(SVG, "svg");
    setAttrs(svg, { viewBox: "0 0 24 24", width: "20", height: "20", "aria-hidden": "true" });
    const line = document.createElementNS(SVG, "path");
    setAttrs(line, { d: path });
    svg.append(line);
    return svg;
}

function setAttrs(node: Element, attrs: Attrs): void {
    for (const [name, value] of Object.entries(attrs)) {
        if (value !== null && value !== undefined) node.setAttribute(name, value);
    }
}
