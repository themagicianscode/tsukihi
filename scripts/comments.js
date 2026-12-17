// Pulls the comments out of TypeScript source, for the prose check.
// TypeScript 7 has no JavaScript API, so this is a small scanner. It skips
// strings, template literals (with nested ${...}) and regex literals, so a
// "//" inside one of them is never read as a comment.

// After these words, a "/" starts a regex, not a division.
const REGEX_AFTER_WORDS = new Set([
    "return",
    "typeof",
    "case",
    "in",
    "of",
    "void",
    "delete",
    "throw",
    "new",
    "else",
    "do",
    "yield",
    "await",
    "instanceof",
]);

/** Whether a "/" after `previous` (the last token's text) starts a regex. */
function regexCanStart(previous) {
    if (previous === "") return true;
    if (/^[\w$]+$/.test(previous)) return REGEX_AFTER_WORDS.has(previous);
    return !/[)\]}]$/.test(previous);
}

/** The text of a comment: no markers, no leading "*" on JSDoc lines, no Stryker markers. */
function commentText(raw) {
    const body = raw.startsWith("//") ? raw.slice(2) : raw.slice(2, -2).replace(/^\*/, "");
    return body
        .split("\n")
        .map((line) => line.replace(/^\s*\*?\s?/, "").trim())
        .filter((line) => !line.startsWith("Stryker disable"))
        .join(" ")
        .trim();
}

/** The end of a string that opens at `start` with `quote`. */
function skipString(source, start, quote) {
    let i = start + 1;
    while (i < source.length && source[i] !== quote) i += source[i] === "\\" ? 2 : 1;
    return i + 1;
}

/** The end of a regex literal that opens at `start`, flags included. */
function skipRegex(source, start) {
    let i = start + 1;
    let inClass = false;
    while (i < source.length && (inClass || source[i] !== "/")) {
        if (source[i] === "\\") i += 1;
        else if (source[i] === "[" || source[i] === "]") inClass = source[i] === "[";
        i += 1;
    }
    const flags = /^[a-z]*/.exec(source.slice(i + 1))?.[0] ?? "";
    return i + 1 + flags.length;
}

/**
 * The end of a template literal that opens at `start`. Comments inside its
 * ${...} parts are collected too.
 */
function skipTemplate(source, start, found) {
    let i = start + 1;
    while (i < source.length && source[i] !== "`") {
        if (source[i] === "\\") i += 2;
        else if (source[i] === "$" && source[i + 1] === "{") i = scan(source, i + 2, found, true);
        else i += 1;
    }
    return i + 1;
}

/** Collects the comment at `start` ("//" or "/*") and returns its end. */
function takeComment(source, start, found) {
    const line = source[start + 1] === "/";
    const close = source.indexOf(line ? "\n" : "*/", start + 2);
    const end = close === -1 ? source.length : close + (line ? 0 : 2);
    found.push({ at: start, text: commentText(source.slice(start, end)) });
    return end;
}

/** One token at `state.i`: a comment, string, template, regex, word or mark. Moves `state.i` past it. */
function step(source, state, found) {
    const { i } = state;
    const c = source[i];
    const next = source[i + 1];
    if (c === "/" && (next === "/" || next === "*")) {
        state.i = takeComment(source, i, found);
        return;
    }
    const literal = literalEnd(source, state, found);
    if (literal !== null) {
        state.i = literal;
        state.previous = "x";
        return;
    }
    const word = /^[\w$]+/.exec(source.slice(i))?.[0];
    if (word !== undefined) state.previous = word;
    else if (!/\s/.test(c)) state.previous = c;
    state.i = i + (word?.length ?? 1);
}

/** The end of a string, template or regex literal at `state.i`, or null. */
function literalEnd(source, state, found) {
    const c = source[state.i];
    if (c === '"' || c === "'") return skipString(source, state.i, c);
    if (c === "`") return skipTemplate(source, state.i, found);
    if (c === "/" && regexCanStart(state.previous)) return skipRegex(source, state.i);
    return null;
}

/**
 * Scans code from `start` to the end, or with `inTemplate` to the "}" that
 * closes a template's ${...}. Returns the index after where it stopped.
 */
function scan(source, start, found, inTemplate) {
    const state = { i: start, previous: "" };
    let depth = 0;
    while (state.i < source.length) {
        const c = source[state.i];
        if (c === "}" && depth === 0 && inTemplate) return state.i + 1;
        if (c === "{") depth += 1;
        if (c === "}") depth -= 1;
        step(source, state, found);
    }
    return state.i;
}

/** Every comment in `source` with its 1-based line, as plain text, in order. Empty ones are left out. */
export function extractComments(source) {
    const found = [];
    scan(source, 0, found, false);
    return found
        .filter(({ text }) => text.length > 0)
        .map(({ at, text }) => ({ line: source.slice(0, at).split("\n").length, text }));
}

/**
 * The comments laid out on their source lines, other lines blank, so a
 * linter's line numbers point into the source file.
 */
export function commentLayer(source) {
    const lines = source.split("\n").map(() => "");
    for (const { line, text } of extractComments(source)) lines[line - 1] = text;
    return lines.join("\n");
}

const SAMPLES = [
    ["const a = 1; // one", ["one"]],
    ['const s = "// not a comment"; /* two */', ["two"]],
    ["const s = '/* no */'; // three", ["three"]],
    ["const r = /\\/\\/ no/g; // four", ["four"]],
    ["const r = /[/]/; // five", ["five"]],
    ["const t = `// no ${x /* six */} /* no */`; // seven", ["six", "seven"]],
    ["const t = `a ${`b ${c}`} // no`;", []],
    ["const half = a / 2; // eight", ["eight"]],
    ["return /x\\/y/.test(s); // nine", ["nine"]],
    ["f(a) / g(b) / 2; // ten", ["ten"]],
    ["/**\n * Eleven, with\n * two lines.\n */", ["Eleven, with two lines."]],
    ["// Stryker disable next-line all: reason\nx();", []],
    ["const o = { a: `}` }; // twelve", ["twelve"]],
];

/** Checks that comments land on their own source lines. */
function layerTest() {
    const layer = commentLayer("a();\n// one\nb(); /* two */\n");
    return layer === "\none\ntwo\n" ? [] : [`commentLayer: got ${JSON.stringify(layer)}`];
}

/** Checks the scanner on samples. Returns the failures, empty when all pass. */
export function selfTest() {
    return SAMPLES.flatMap(([source, expected]) => {
        const actual = extractComments(source).map(({ text }) => text);
        return JSON.stringify(actual) === JSON.stringify(expected)
            ? []
            : [
                  `${JSON.stringify(source)}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
              ];
    }).concat(layerTest());
}
