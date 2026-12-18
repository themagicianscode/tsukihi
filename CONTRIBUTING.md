# Contributing

Thank you for your help. Bug reports, ideas, documentation fixes and code
are all welcome.

## Before you start

- Look at the [open issues](https://github.com/themagicianscode/tsukihi/issues) first.
- For a bug or an idea, open an issue with a template.
- For a large change, open an issue before you write code. Then we can agree
  on the approach first.
- For a security problem, do not open an issue. Read [SECURITY.md](SECURITY.md).

## Make a change

1. Fork the repository and make a branch.
2. Set up the tools. [README.md](README.md#development) lists the
   requirements and the commands.
3. Make the change. Add or change tests for it.
4. Run `npm run ci`. It must pass. Each check tells you how to fix what it
   finds.
5. Open a pull request. Fill in each heading of the template.

The repository is the source of truth for the rules. Do not copy them into
other files. Read them where they are:

- Mechanical rules: `biome.json`, `scripts/lint.js`, the tests and the git
  hooks. The checks enforce them.
- Judgment rules for agents and people: [CLAUDE.md](CLAUDE.md) and
  `.claude/rules/`.
- Why we made a decision: [docs/decisions/](docs/decisions/).
- How the picker behaves: [docs/picker-statechart.md](docs/picker-statechart.md).

## Commits

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org).
The `commit-msg` hook checks them. The release version comes from them.
Write prose in simple technical English (ASD-STE100). `npm run lint:prose`
checks it.

## Guard files

Some files define what "passing" means: checks, budgets, fixtures, configs
and hooks. `.claude/hooks/guard-list.mjs` lists them. The maintainer reviews
each change to them. If a check is wrong, say why in the pull request. Do
not make it weaker to get your change through.

## Code of conduct

All contributors follow the [code of conduct](CODE_OF_CONDUCT.md).
