# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. Look at every session of the change, not only this one. The build's failed checks and the person's corrections are in its session logs, which Claude Code keeps in `~/.claude/projects/`.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. Twice means on two changes, or the same kind of mistake twice on this one. "Seen once" below holds the first times.
3. Add a mistake seen for the first time to "Seen once", unless a check now catches it. Remove an entry once step 2 has dealt with it.
4. Remove anything out of date.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Seen once

The change, the mistake and what caught it.

- `dark-mode`: Playwright's `toHaveScreenshot` passed a real color change, `#456C79` to `#7F9CA6`, because by default it ignores small differences in each pixel. Caught when a comparison that should have failed passed. A pixel-exact comparison needs `{ threshold: 0, maxDiffPixels: 0 }`.
