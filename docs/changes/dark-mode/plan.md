# Plan: dark mode

Builds the intent in `intent.md`, as `docs/spec.md` now describes it: the toggle (App shell), decision 8, the Frontend bullets on light and dark mode, and the dark columns in Visual design. No backend change and no new dependency.

## Files that change

**Docs**

| File | Change |
|---|---|
| `docs/spec.md` | Three test rows made to match this plan (Phase 0) |
| `docs/STATUS.md` | Dark mode done (Phase 5) |
| `docs/changes/dark-mode/*.png` | New: `dashboard-light`, `dashboard-dark`, `pipeline-light`, `pipeline-dark` |

**Tokens and global styles**

| File | Change |
|---|---|
| `frontend/src/styles/tokens.css` | New tokens: `--white`, `--axis`, `--primary-hover`, `--alert-hover`, `--overlay`, and shadow tokens for card hover, tooltips and messages, popovers and dialogs. The stage and status text tokens point at `--midnight` and `--white` instead of `--ink` and `#fff`. `color-scheme: light`. Then a `:root[data-theme='dark']` set with the spec's dark values and `color-scheme: dark`. Dark mode's floating edge is a 1px `--line` ring inside the tooltip, message and popover shadow tokens, so light mode gets no border and nothing moves. |
| `frontend/src/styles/global.css` | Primary button text `--midnight`, its hover `--primary-hover`. Delete button text `--white`, its hover `--alert-hover`. The checked checkbox's tick `--midnight`. Sonner's own color variables (`--normal-bg`, `--normal-text`, `--normal-border`) set from the tokens, and its shadow from a token. A rule that turns transitions off while `data-theme-switching` is on `<html>`. |
| `frontend/index.html` | A few lines of inline script in `<head>`: if `accountable.theme` in local storage is `dark`, set `data-theme="dark"` and `color-scheme: dark` on `<html>`, inside a try/catch. Nothing else reads storage before the app loads. |

**Components that name a color today**

| File | Change |
|---|---|
| `frontend/src/components/Chips.module.css` | Status chip text `--midnight`; Late label text `--white` |
| `frontend/src/components/Timeline.module.css` | Overdue state text `--white`; due state text `--midnight` |
| `frontend/src/components/Picker.module.css` | Popover shadow token |
| `frontend/src/components/RecordDialog.module.css`, `DeleteDialog.module.css` | `--overlay` backdrop and the dialog shadow token |
| `frontend/src/dashboard/Dashboard.module.css` | Chart tooltip shadow token |
| `frontend/src/pipeline/Board.module.css` | Card hover shadow token |
| `frontend/src/dashboard/RevenueLine.tsx` | Every hex becomes `var(--token)`: line and dots `--primary`, dot ring `--panel`, grid `--line`, axis `--axis`, ticks and "so far" `--ink-muted`, cursor `--ink-faint`, highest-month label `--ink` |
| `frontend/src/dashboard/WonLostBars.tsx` | The same for the axis, grid, ticks and cursor (`--tint`). Won `--primary`; lost bar and legend swatch `--stage-lost` |
| `frontend/src/components/Sidebar.tsx` | The mark's three bars use `--primary`, `--secondary` and `--tertiary`. Renders ThemeToggle at the bottom. |
| `frontend/src/components/Sidebar.module.css` | The sticky inner part becomes a full-height column, so the toggle stays at the bottom of the window. The toggle uses the section links' style. |

**New**

| File | What it is |
|---|---|
| `frontend/src/lib/theme.ts` | `currentTheme()` reads `data-theme` from `<html>`. `setTheme(mode)` turns transitions off for one frame, sets or removes the attribute, and saves the choice. If storage fails it carries on for this visit. Holds the storage key, with a comment that `index.html` repeats it. |
| `frontend/src/components/ThemeToggle.tsx` | The button: Moon and "Dark mode" in light mode, Sun and "Light mode" in dark mode. Its state starts from `currentTheme()`. |
| `frontend/src/styles/tokens.test.ts`, `lib/theme.test.ts`, `components/ThemeToggle.test.tsx` | Unit tests (see Proof) |
| `e2e/theme.spec.ts` | End-to-end test (see Proof) |

**Tests that change**

| File | Change |
|---|---|
| `frontend/src/components/Sidebar.test.tsx` | The toggle is in the sidebar |
| `frontend/src/test/setup.ts` | Clears local storage, `data-theme` and `data-theme-switching` after each test, so the mode can't leak between tests |

No other file changes. Funnel, OpenPipeline, StageProgress and DealCard already use `var(--stage-*)`, so they follow the mode through the tokens.

## Order of work

Each phase ends with `npm run check:quick` passing. Phases 1 and 5 also run the light-mode comparison.

### Phase 0: a light-mode baseline

1. Before touching any code, write a temporary `e2e/zz-light-baseline.spec.ts`. It opens the dashboard, each table, a record page of each kind, the board, an open Add deal dialog with its organization picker open, and a delete dialog. For each one it calls `toHaveScreenshot` on the page area, which leaves out the sidebar, where the toggle will go. Run it once with `--update-snapshots` to record today's look.
2. Change the three spec test rows to match this plan:
   - `lib/theme.test.ts`: reading the page's mode, switching it, saving the choice, and carrying on when storage fails.
   - `ThemeToggle.test.tsx`: its label in each mode, and switching.
   - `theme.spec.ts`: add "light when an unknown value is saved" and "colors change at once". Reading local storage now happens only in `index.html`, so these move from the unit test to the end-to-end test.

### Phase 1: every color in tokens, light mode only

1. Add the new tokens to `tokens.css`, with today's values.
2. Replace every raw color in the files above with its token. Switch text and icons on bright fills to `--midnight` and `--white`. In light mode both have the same value as `--ink` and `#fff` had, so nothing changes on screen.
3. Write `styles/tokens.test.ts`, with the no-raw-color check and the light contrast pairs.
4. Run the baseline spec. Every screenshot must match the pixel. If one doesn't, a token value is wrong, and the snapshot is never updated to make it pass.

### Phase 2: the dark values

1. Add the `:root[data-theme='dark']` set and `color-scheme` to `tokens.css`, with the dark shadows and their edge rings.
2. Add the dark contrast pairs to `tokens.test.ts`.
3. Look at every section in Chrome with `data-theme="dark"` set by hand, before the toggle exists, and fix what the tokens missed.

### Phase 3: the toggle

1. Write `lib/theme.ts` and `ThemeToggle.tsx`, with their unit tests.
2. Put the toggle in the sidebar, and add the `index.html` script.
3. Add the reset to `test/setup.ts`, and the toggle to `Sidebar.test.tsx`.

### Phase 4: end-to-end

1. Write `e2e/theme.spec.ts`.
2. Run the full `npm run check`.

### Phase 5: by eye, screenshots and wrap-up

1. Use every section and action in Chrome in both modes with the console open. Look especially at the Picker over a dialog, chart tooltips, success and error messages, date pickers, scrollbars, a dragged card and a 1280 by 720 window.
2. Run the baseline spec one last time. Then delete it and its snapshot folder, and check `git status` shows neither.
3. Take the four screenshots at 1440 by 900, from servers on spare ports with a throwaway database under `tmp/`, seeded with sample data and today frozen at December 3, 2026, 3:00 PM. Never use `data/accountable.db`. Save them to `docs/changes/dark-mode/`.
4. Update `docs/STATUS.md`, and run `npm run check` one last time. At Deploy, after the review fixes, follow `docs/IMPROVE.md`.

## Risks

- **Light mode drifting.** Moving about 35 raw colors into tokens could change a shade or a shadow without anyone noticing. Phase 0's baseline and Phase 1's pixel-exact comparison catch that, before any dark value exists.
- **A flash of the wrong mode.** In development Vite adds the CSS from JavaScript, so the first paint can come before any styles. A dark page would then flash the browser's white. The `index.html` script sets `color-scheme: dark` as well as the attribute, so the browser's own background is dark from the start. The end-to-end test checks both at the moment the HTML has finished parsing, before the app's scripts run.
- **Black on black.** Pickers inside dialogs, chart tooltips over black panels and messages over panels have nothing to set them apart in dark mode. The edge ring in the shadow tokens (decision 8) fixes that without a border, which would shift light mode's layout by a pixel.
- **`--ink` on bright fills.** It's right in light mode and wrong in dark mode, and no automatic check can tell text on a fill from text on a panel. The Files table lists every case found by searching. Phase 2's look in dark mode catches any that were missed.
- **Transitions on switch.** Buttons and sidebar links animate their background, so they'd fade while everything else switches at once. `setTheme` turns transitions off for one frame, and the end-to-end test reads a button's color straight after the click.
- **Recharts and `var()`.** The charts put `var(--token)` in SVG attributes. Chrome resolves them, but jsdom doesn't, so the unit tests mustn't check chart colors. No current test does.
- **Sonner's own theme.** Sonner sets its own colors for its light theme, and its success and error icons have their own colors. Setting its variables from the tokens covers the toast itself. The icons get checked by eye in dark mode.
- **The storage key in two places.** `index.html` can't import from `lib/theme.ts`, so the key `accountable.theme` is written in both. The end-to-end reload test fails if they ever differ.
- **The no-raw-color check catching too much.** A `#` in a URL or a word like `white-space` could look like a color. If that happens, tighten the pattern. Never add an allow-list or a disable comment.
- **The toggle at the bottom of a short window.** A sticky, full-height sidebar has to fit the five sections and the toggle at 1280 by 720. Phase 5 checks this.
- **Leftovers.** The temporary baseline spec and its snapshots only match this machine, so they'd fail on CI. Phase 5 deletes them and checks before the commit.
- **Coverage.** `lib/theme.ts` and ThemeToggle are new code, and their tests keep frontend coverage over 80%. The `index.html` script isn't counted, and the end-to-end test covers it.

## Proof

**Unit tests (Vitest)**

| File | Proves |
|---|---|
| `styles/tokens.test.ts` (new) | It reads `tokens.css` as text and works out each token's value in each mode, following `var()`. The dark set only names tokens the light set has. It checks every contrast pair the spec states. **Light mode:** `--ink`, `--ink-muted` and the five text tokens are at least 4.5:1 on `--panel` and `--bg`. **Dark mode:** the same tokens are at least 4.5:1 on `--panel`, `--bg` and `--tint`. **Both modes:** Midnight is at least 4.5:1 on Sea Green, Marigold and Coral; white on dark Negotiation is at least 4.5:1, and so is `--ink` on dark Lost. Finally, it checks that no `.css`, `.ts` or `.tsx` file under `src/` outside `tokens.css` names a color, leaving out test files. |
| `lib/theme.test.ts` (new) | `currentTheme()` follows the attribute. `setTheme` sets and removes it, saves the choice, and turns transitions off only until the next frame. A storage that fails on write still switches the page. |
| `components/ThemeToggle.test.tsx` (new) | The button reads "Dark mode" in light mode and "Light mode" in dark mode. A click switches the page's mode and saves it. |
| `components/Sidebar.test.tsx` (changed) | The toggle is in the sidebar, after the five sections |
| Every existing frontend test | Unchanged and passing, which shows the move to tokens changed no behavior |

**End-to-end tests (Playwright)**

| File | Proves |
|---|---|
| `e2e/theme.spec.ts` (new) | **Default:** a fresh browser opens in light mode, with the page background `rgb(240, 244, 245)` and a "Dark mode" button. **Switching:** a click turns the page and a panel dark (`#04232E`, `#000000`), and a button already has its dark color straight after the click. **Remembered:** the mode survives a reload and opening another section by address. **No flash:** an init script records `data-theme` and `color-scheme` at `readystatechange` "interactive", before the app's modules run, and both say dark. **Unknown values:** with `accountable.theme` set to something else, the page opens light. **Coverage:** every section, a record page, an open dialog and a message after a save, all in dark mode, with the fixture's clean-console check passing. **Switching back:** light mode returns and is remembered. |
| Every existing end-to-end test | Unchanged and passing in light mode, including the color checks in `deals.spec.ts` |

**Other proof**

- `npm run check` passes (success criterion 1).
- `e2e/theme.spec.ts` covers the toggle and reload (success criterion 2).
- The four screenshots are in `docs/changes/dark-mode/` (success criterion 3).
- The light-mode baseline matched to the pixel at the end of Phase 1 and again in Phase 5, so light mode looks as it did apart from the toggle.
- The by-eye check in Phase 5 was done in both modes, with a clean console.
