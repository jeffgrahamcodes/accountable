# Spec: Light and dark mode

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers light and dark mode: the theme choice in the menu (Light, Dark or System), how the choice is kept and how the page follows it (decision 12). The menu is in `shell.md`, and the colors' light and dark values, and decision 8, are in `design.md`.

## Decisions

12\. **System by default.** Before there was a System choice, light mode was the default. Now a browser with no saved choice follows the device, as people expect of a web app. A browser that saved Light or Dark from the old toggle keeps it.

### Smaller rules

- **The mode is kept by the browser,** not with the data or the person. It's remembered after a refresh and a restart, `npm run seed` doesn't change it, and signing out or signing in as someone else leaves it as it is. Another browser starts on System.

---

# Part 1: Requirements

## Theme

- **The theme** is chosen in the menu under your initials, so it's on every page: Light, Dark or System, with a check by the current choice.
  - System follows the device's light or dark setting, and when the device switches, the app switches with it at once, without a refresh.
  - System is the default (decision 12).
  - The choice is remembered after a refresh and a restart. Every page, the sign-in screen included, opens in it straight away, with no flash of the other mode.
  - Every part of the app follows the mode: the sign-in screen, every section and record page, the top bar, the menu, search results, the charts, dialogs, pickers, tooltips, messages and the server-down message, and the browser's own scrollbars and date pickers.
  - Switching changes every color at once, with no fade.

---

# Part 2: Design

## Frontend

- **Light and dark mode:**
  - `tokens.css` holds the light values on `:root` and the dark values on `:root[data-theme='dark']`. It also sets CSS `color-scheme` for each mode, so the browser's scrollbars and date and time pickers follow.
  - The mode is the `data-theme` attribute on `<html>`, always `light` or `dark`. The choice is saved in local storage as `accountable.theme`: `light`, `dark` or `system`. Anything else, or storage that can't be read, means System. The menu still works then, for that visit.
  - System gives dark when `prefers-color-scheme: dark` matches, and light otherwise. While System is chosen, the app listens for that media query's change and sets the attribute again.
  - A few lines of script in `index.html` read the choice and set the attribute before the app loads, so a dark page never shows light first.
  - Choosing in the menu sets the attribute and saves the choice. Nothing is fetched or re-rendered for it apart from the menu itself, because every color comes from a token.
  - The charts give Recharts `var(--token)` colors, and Sonner's messages are styled with the tokens, so both follow the mode with no code of their own.
