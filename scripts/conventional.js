// Conventional Commits 1.0.0 (https://www.conventionalcommits.org) and the
// semantic version bump they imply. Used by the commit-msg hook and by
// scripts/release.js. `node scripts/conventional.js --self-test` checks it.

export const TYPES = [
    "feat",
    "fix",
    "perf",
    "refactor",
    "docs",
    "test",
    "build",
    "ci",
    "style",
    "chore",
    "revert",
];

const HEADER = /^(?<type>[a-z]+)(?:\((?<scope>[a-z0-9-]+)\))?(?<breaking>!)?: (?<subject>\S.*)$/;
// Messages git writes itself; they are not checked.
const GENERATED =
    /^(?:Merge (?:pull request|branch|remote-tracking branch|tag|commit) |Revert "|fixup! |squash! |amend! )/;
const MAX_HEADER = 72;

/**
 * Parses a commit message. Returns { type, scope, breaking, subject } or
 * { problem } with the reason it is not a conventional commit.
 */
export function parseCommit(message) {
    const header = message.split(/\r?\n/, 1)[0] ?? "";
    if (GENERATED.test(header)) return { generated: true };
    const match = HEADER.exec(header);
    if (match?.groups === undefined) {
        return { problem: 'the first line must look like "type(scope): subject"' };
    }
    const { type, scope, breaking, subject } = match.groups;
    if (!TYPES.includes(type)) return { problem: `"${type}" is not one of: ${TYPES.join(", ")}` };
    if (header.length > MAX_HEADER)
        return { problem: `the first line is over ${MAX_HEADER} characters` };
    if (subject.endsWith(".")) return { problem: "the subject must not end with a full stop" };
    const breakingFooter = /^BREAKING[ -]CHANGE: /m.test(message);
    return { type, scope, breaking: breaking === "!" || breakingFooter, subject };
}

/**
 * The bump a set of commits needs: "major", "minor", "patch" or null.
 * Before 1.0.0 a breaking change bumps the minor version (SemVer item 4).
 */
export function bumpFor(commits, currentMajor) {
    const parsed = commits.map(parseCommit).filter((c) => c.type !== undefined);
    if (parsed.some((c) => c.breaking)) return currentMajor === 0 ? "minor" : "major";
    if (parsed.some((c) => c.type === "feat")) return "minor";
    if (parsed.some((c) => c.type === "fix" || c.type === "perf")) return "patch";
    return null;
}

/** The version after `bump`. Only plain x.y.z versions; pre-releases are refused. */
export function nextVersion(version, bump) {
    if (!/^\d+\.\d+\.\d+$/.test(version))
        throw new Error(`${version} is not a plain x.y.z version`);
    const [major, minor, patch] = version.split(".").map(Number);
    if (bump === "major") return `${major + 1}.0.0`;
    if (bump === "minor") return `${major}.${minor + 1}.0`;
    if (bump === "patch") return `${major}.${minor}.${patch + 1}`;
    return version;
}

if (process.argv[2] === "--self-test") selfTest();

function selfTest() {
    const ok = (message) => parseCommit(message).problem === undefined;
    const cases = [
        [ok("feat(core): add range checks"), true],
        [ok("fix!: drop the default zone"), true],
        [ok("Merge pull request #6 from x/y"), true],
        [ok("fixup! feat: add x"), true],
        [ok('Revert "feat: add x"'), true],
        [ok("Merge tag 'v1.0.0'"), true],
        [ok("feat(core): add x\r\n\r\nbody"), true],
        [ok("Add things"), false],
        [ok("feature: add x"), false],
        [ok("feat: add x."), false],
        [ok("feat:add x"), false],
        [ok(`feat: ${"x".repeat(80)}`), false],
        [parseCommit("feat: x\n\nBREAKING CHANGE: y").breaking, true],
        [bumpFor(["fix: a", "feat: b"], 0), "minor"],
        [bumpFor(["fix!: a"], 0), "minor"],
        [bumpFor(["fix!: a"], 1), "major"],
        [bumpFor(["perf: a", "docs: b"], 1), "patch"],
        [bumpFor(["docs: a", "Old style message"], 1), null],
        [nextVersion("0.1.9", "minor"), "0.2.0"],
        [nextVersion("1.2.3", "patch"), "1.2.4"],
    ];
    const failed = cases.filter(([got, want]) => got !== want);
    for (const [got, want] of failed) console.error(`expected ${want}, got ${got}`);
    console.log(
        failed.length === 0 ? `conventional: ${cases.length} cases ok` : "conventional: FAILED",
    );
    process.exit(failed.length === 0 ? 0 : 1);
}
