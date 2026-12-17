# 0003: No hosted CI for now

Replaced by 0008 (2026-12-17): the repo is public, and CI runs on GitHub.

Decided: 2026-12. Checked by: the git pre-push hook and the Claude Code Stop
hook, which both run `npm run ci`.

The repo is private, and hosted runner minutes cost money. `npm run ci` runs
locally before every push instead. A self-hosted runner is in the backlog: a
gate that runs on a machine the agent doesn't control is stronger.
