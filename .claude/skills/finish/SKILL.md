---

name: finish
description: Finish a change in Tsukihi before you report done or open a PR. Use when the code for a task is written and you are about to commit, push or hand it over.
---

# Finish a change

Do these steps in order. Do not skip a step because the change looks small.

1. Run `npm run ci`. Fix every failure. Each message names its fix.
2. Run `/simplify` on the diff. Apply the fixes it keeps.
3. Run `npm run ci` again.
4. Run `/code-review`. Use `medium`. Use `high` when the diff touches
   `src/core/zone.ts`, DST handling, `src/core/ics.ts` or a guard file
   (`.claude/hooks/guard-list.mjs`).
5. Fix the real findings. Run `npm run ci` again.
6. If a finding is a mistake that can come back, run `/add-check` for it.
7. Collect the review artifacts: the ci result, test count, size, and for
   UI changes the screenshots (WebKit and Chromium, desktop and phone).
8. Commit (Conventional Commits) and open the PR. Write the body to a file
   first, with the headings of `.github/pull_request_template.md`, then
   pass it with `--body-file` or `-F body=@<file>`. A hook checks the
   headings and the STE prose, and it refuses an inline body.
9. Merge only when the merge policy allows it: every check passes, the
   review bot has cleared the PR, and the person approved every guard-file
   change. Otherwise tell the person what the PR waits on.
