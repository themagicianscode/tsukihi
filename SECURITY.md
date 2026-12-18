# Security policy

## Supported versions

Only the latest release on [npm](https://www.npmjs.com/package/tsukihi) gets
security fixes. Before version 1.0.0, a fix comes in a new patch or minor
release.

## Report a vulnerability

Do not open a public issue, pull request or discussion for a security
problem.

Report it privately with GitHub's private vulnerability reporting:

1. Go to the [Security tab](https://github.com/themagicianscode/tsukihi/security).
2. Select **Report a vulnerability**.
3. Write what you found, the affected version and the steps to reproduce it.

Only you and the maintainer can see the report. The maintainer replies in
the advisory. When a fix is ready, the maintainer releases it, publishes the
advisory and credits you, unless you ask for no credit.

## Scope

Tsukihi has no runtime dependencies. Releases go to npm from GitHub Actions
with provenance. The repository keeps no npm token
([decision 0008](docs/decisions/0008-release-from-github.md)).

Examples of problems to report:

- Text from a user or a page that the picker runs as markup or script.
- Output of `toICS` or `mapLinks` that a calendar or map app reads as
  something other than the data given.
- A release on npm that does not match the source in this repository.
