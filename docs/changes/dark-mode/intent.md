# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

- The toggle sits at the bottom of the sidebar: an icon button with a label, "Dark mode" or "Light mode".
- Dark mode follows the brand's surfaces literally: a `#04232E` page with pure black (`#000000`) panels, cards and dialogs, and Sea Mist ink.
- Negotiation's Midnight fill would almost disappear on the dark page, and Lost's Sea Mist would be the brightest color on screen. So in dark mode only, Negotiation gets a lighter blue from the Midnight family and Lost a dim grey, both as tokens. The other four stages keep their colors, and decision 1 in spec.md gets a note about dark mode.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
