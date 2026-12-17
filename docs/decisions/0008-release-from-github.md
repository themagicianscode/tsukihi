# 0008: Releases publish from GitHub Actions

Decided: 2026-12-17. Makes one exception to 0003.

`.github/workflows/release.yml` publishes tsukihi to npm when the owner
pushes a `v*` tag. It is the only hosted workflow. Pull requests still use
the local `npm run ci`, as 0003 says.

- npm trusted publishing checks the GitHub OIDC token, so the repo and the
  workflow keep no npm token. It needs npm 11.5.1 and Node 22.14 or newer.
- The workflow runs the full `npm run ci`, with Chromium and WebKit. A
  release does not need a Mac for the WebKit tests.
- The workflow runs `npm stage publish`, not `npm publish`. npm keeps the
  new version in a staging area. It goes live only when the owner approves
  it on npmjs.com with 2FA. A leaked workflow can't ship a version alone.
  Staged publishing needs npm 11.15.0 or newer.
- The tag must match the version in `package.json`. If that version is
  already on npm, the workflow does not publish it again.
- Agents prepare the release commit. Only the owner pushes the tag.
- The repo is public, so npm adds a provenance statement. npm checks it
  against `repository.url` in `package.json`, so that field must name this
  repo.
- Trusted publishing does not support self-hosted runners yet, so the
  release job uses a GitHub-hosted runner.
