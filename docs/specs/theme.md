# Spec: Light and dark mode

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers light and dark mode: the toggle, how the choice is kept and how the page follows it. The colors' light and dark values, and decision 8, are in `design.md`.

## Decisions

### Smaller rules

- **The mode is kept by the browser,** not with the data. It's remembered after a refresh and a restart, and `npm run seed` doesn't change it. Another browser on the same computer starts in light mode.

---

# Part 1: Requirements

## App shell

- **Light and dark mode.** A button at the bottom of the sidebar switches between the two modes, so it's on every page. It names the mode it switches to: "Dark mode" with a moon icon in light mode, and "Light mode" with a sun icon in dark mode.
  - Light mode is the default.
  - The choice is remembered after a refresh and a restart. Every page opens in it straight away, with no flash of the other mode.
  - Every part of the app follows the mode: every section and record page, the charts, dialogs, pickers, tooltips, messages and the server-down message, and the browser's own scrollbars and date pickers.
  - Switching changes every color at once, with no fade.

---

# Part 2: Design

## Frontend

- **Light and dark mode:**
  - `tokens.css` holds the light values on `:root` and the dark values on `:root[data-theme='dark']`. It also sets CSS `color-scheme` for each mode, so the browser's scrollbars and date and time pickers follow.
  - The mode is the `data-theme` attribute on `<html>`, and the choice is saved in local storage as `accountable.theme`, `light` or `dark`. Anything else, or storage that can't be read, means light mode. The toggle still works then, for that visit.
  - A few lines of script in `index.html` set the attribute before the app loads, so a dark page never shows light first.
  - The toggle sets the attribute and saves the choice. Nothing is fetched or re-rendered for it apart from the toggle itself, because every color comes from a token.
  - The charts give Recharts `var(--token)` colors, and Sonner's messages are styled with the tokens, so both follow the mode with no code of their own.
