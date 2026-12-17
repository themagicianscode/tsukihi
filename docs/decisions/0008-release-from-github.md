# 0008: Releases and PR checks run on GitHub Actions

Decided: 2026-12-17. Replaces 0003 now that the repo is public.

The repo is public, so GitHub-hosted runners cost nothing. Two workflows run
there. The local `npm run ci` in the git hooks stays.

- `.github/workflows/ci.yml` runs the full `npm run ci`, with Chromium and
  WebKit, on every PR and on main. A ruleset on main requires its `ci`
  check before a merge.
- `.github/workflows/release.yml` runs when main gets a `package.json`
  version that has no `v*` tag yet. It runs `npm run ci`, stages the
  package on npm, then makes the tag and the GitHub release from the
  `CHANGELOG.md` entry. It makes the tag in the same run because a tag that
  `GITHUB_TOKEN` pushes starts no other workflow.

Two people-gates stay. The version bump changes `package.json`, a guard file,
so the owner approves the bump PR. Then the owner approves the staged
version on npmjs.com with 2FA.

- npm trusted publishing checks the GitHub OIDC token, so the repo and the
  workflow keep no npm token. It needs npm 11.5.1 and Node 22.14 or newer.
  npm ties the trust to the file name `release.yml`.
- The workflow runs `npm stage publish`, not `npm publish`. A leaked
  workflow can't ship a version alone. Staged publishing needs npm 11.15.0
  or newer.
- If npm already has the version, the workflow does not stage it again.
- npm adds a provenance statement for a public repo. npm checks it against
  `repository.url` in `package.json`, so that field must name this repo.
- Trusted publishing does not support self-hosted runners yet.
