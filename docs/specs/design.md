# Spec: Visual design

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers the visual design: the color tokens in both modes, stage and status colors (decision 1), dark mode's surfaces (decision 8), contrast, type, shapes and spacing, charts, motion, words (sign-in, search and the menu's included), the formats for money and dates, and the mockups. Each screen's own design notes are with its area.

## Decisions

1\. **Stage colors.** The brand gives its colors in order (Sea Green, Marigold, Coral, then Cerulean, then Raspberry) and names pipeline stages as an example. There are six stages, though, and taking the order literally makes New green and Won Raspberry, the alert color. So meaning comes first, using only brand colors: New Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green, Lost grey (Sea Mist). Raspberry is kept for alerts only: late deals and overdue follow-ups. In dark mode, Midnight would almost disappear on the dark page, and Sea Mist would be the brightest color on screen, so lost deals would stand out more than won ones. So in dark mode only, Negotiation is a lighter blue from the Midnight family and Lost is a dim grey (see Stage and status colors). The other four stages keep their colors in both modes.

8\. **Dark mode's surfaces.** The brand gives dark mode a `#04232E` page with black panels and cards. That makes panels darker than the page, which is the reverse of most dark designs, but it's taken literally: panels, cards, tiles, the sidebar and dialogs are pure black. Shadows don't show on black, so two things replace them in dark mode. Dialogs sit over a backdrop in the page color, which hides the black panels behind them. Floating surfaces that can open over a black panel (pickers, menus, chart tooltips and messages) get a 1px `--line` edge. The brand's "no outline" rule is about panels, and these aren't panels. Light mode keeps its shadows and has no edges.

### Smaller rules

- **Money shows as `$48,500`.** The dollar sign is its currency, since everything is in US dollars. Chart axes shorten large amounts to `$1.2M`. Everywhere else shows the full amount.
- **Dates show as `Dec 18, 2026`,** without the year when it's this year on cards and timelines. Timeline times read `Today, 10:30 AM`, `Yesterday, 4:15 PM` or `Nov 28, 2:00 PM`.
- **Fonts are bundled with the app,** not loaded from Google Fonts, so no page waits on another site and `npm run dev:local` and the tests work without an internet connection.

### Worth knowing

- **Contrast.** On white, Sea Green (1.9:1), Marigold (1.6:1) and Coral (2.4:1) are too light for text, so text in those colors uses the darker shades under Visual design. White text on Cerulean (4.0:1) and Raspberry (3.6:1), as the brand pairs them, is below the usual 4.5:1 for small text, so those pairings are used only for bold labels and buttons. Accessibility isn't a formal target, but this keeps text readable all the same.
- **Contrast in dark mode.** The same rules hold. On the dark page, Cerulean (4.1:1) is too dark for small text, and the brand says to lighten Sea Green and Marigold for text on dark backgrounds. So dark mode has its own lighter text versions of all five bright colors. Each one is at least 4.5:1 on black, on the page and on `--tint`, and so are `--ink` and `--ink-muted`. Text on the bright fills is the same in both modes: Midnight on Sea Green, Marigold and Coral, and white on Cerulean and Raspberry.

---

# Part 2: Design

## Visual design

### Color tokens

Every color in the app is a token in `frontend/src/styles/tokens.css`, with a light and a dark value. No other file names a color: not the charts, not white text, not shadows or backdrops. Light mode's values are the ones the app had before dark mode, so it looks the same.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F0F4F5` | `#04232E` | Page background |
| `--panel` | `#FFFFFF` | `#000000` | Panels, cards, tiles, the sidebar, dialogs, tables, floating surfaces |
| `--ink` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | Text and icons |
| `--ink-muted` | `#456C79` | `#7F9CA6` | Secondary text, column headings (5.7:1 on white; 7.2:1 on black) |
| `--ink-faint` | `#6A8994` | `#557481` | Placeholders and disabled text only |
| `--line` | `#E3EAEC` | `#1A3B47` | Table row dividers, input borders at rest, dark mode's floating edges |
| `--tint` | `#F5F8F9` | `#0A2F3B` | Row hover, secondary buttons, column background on the board |
| `--axis` | `#C9D5D9` | `#2C4F5B` | Chart axis lines |
| `--primary` | `#06D6A0` Sea Green | same | Primary buttons (Midnight text), Won, the main chart series |
| `--primary-hover` | `#05C793` | same | Primary buttons on hover |
| `--secondary` | `#FFC145` Marigold | same | Qualified, the second chart series |
| `--tertiary` | `#F78C6B` Coral | same | Proposal, Lead |
| `--info` | `#118AB2` Cerulean | same | New, focus rings |
| `--alert` | `#EF476F` Raspberry | same | Late, overdue, Delete buttons (white bold text) |
| `--alert-hover` | `#E0365F` | same | Delete buttons on hover |
| `--mist` | `#CDD8DB` Sea Mist | `#44555B` dim grey | Lost, neutral chips, input borders on hover, the board's drop outline |
| `--midnight` | `#073B4C` | same | Text on Sea Green, Marigold, Coral and light mode's Lost; Negotiation's fill in light mode |
| `--white` | `#FFFFFF` | same | Text on Cerulean, Raspberry and Negotiation |
| `--overlay` | Midnight at 28% | `#04232E` at 80% | The backdrop behind dialogs (decision 8) |

- **Text and icons on a bright fill** use `--midnight` or `--white`, never `--ink`, because `--ink` turns light in dark mode.
- **Shadows** are tokens too. In light mode they're Midnight at low opacity, as before. In dark mode they're black and barely show, so floating surfaces get a 1px `--line` edge instead (decision 8).

Text versions of the bright colors, for small text and links. In light mode each is at least 4.5:1 on white and `--bg`. In dark mode each is a lighter tint, at least 4.5:1 on black, `--bg` and `--tint`:

| Token | Light | Dark |
|---|---|---|
| `--primary-text` | `#037C5D` | `#4FE3BB` |
| `--secondary-text` | `#8A6825` | `#FFD27A` |
| `--tertiary-text` | `#A15B46` | `#FAA88E` |
| `--info-text` | `#0F7799` | `#5CBEDF` |
| `--alert-text` | `#C43A5B` | `#F57E9A` |

### Stage and status colors

Stages (decision 1):

| Stage | Fill | Text on the fill | In dark mode |
|---|---|---|---|
| New | Cerulean | white, bold | the same |
| Qualified | Marigold | Midnight | the same |
| Proposal | Coral | Midnight | the same |
| Negotiation | Midnight | white | `#2A6F87`, a lighter Midnight blue, with white text (5.6:1) |
| Won | Sea Green | Midnight | the same |
| Lost | Sea Mist | Midnight | `#44555B`, a dim grey, with Sea Mist text (5.4:1) |

In dark mode, Negotiation's fill is 3.7:1 on black, so its chips, dots and bars stay visible. Lost's is 2.7:1, quieter than every other stage, as Sea Mist is in light mode.

Contact statuses run from Coral to Sea Green as a contact warms up: Lead Coral, Qualified Marigold, Customer Sea Green, each with Midnight text, in both modes.

Chips are pills with a fill, or a colored dot and text where a fill would be too heavy, such as column headers.

### Type

| Use | Font | Size and weight |
|---|---|---|
| Page title | Instrument Sans | 28px, 600 |
| Panel title | Instrument Sans | 16px, 600 |
| Body and table text | Instrument Sans | 14px, 400 |
| Initials in the top bar | Instrument Sans | 13px, 700, white on Cerulean |
| Column headings, labels | Instrument Sans | 12px, 600, muted ink |
| Dashboard summary line, empty states | Instrument Serif | 22px for the summary line; italic for empty states |
| Money, counts, percentages, dates in tables and cards | JetBrains Mono | 13 to 14px in tables; 28px, 500 in dashboard figures |

Numbers in tables are right-aligned with tabular figures so they line up.

### Shapes and spacing

- **Spacing** is on a 4px grid. The usual gaps are 8, 12, 16, 24 and 32px.
- **Corners:** panels 16px, cards and dialogs 12px, buttons and inputs 10px, chips fully rounded.
- **Panels** have no outline. They stand apart from the page by their fill: white with a faint shadow on the light page, and black on the dark one.
- **Shadows.** A dragged card gets a deeper shadow. In dark mode shadows barely show, and floating surfaces get a 1px `--line` edge instead (decision 8).
- **Borders.** No panel has a border on one edge, and the top of the page has no rule under it. Late cards are marked by their label and date color, not a colored stripe.
- **Inputs** have a 1px `--line` border, with a 2px Cerulean focus ring that every focusable element shares.
- **Buttons:**
  - Primary: Sea Green with Midnight text, in both modes.
  - Secondary: `--tint` with `--ink` text.
  - Destructive: Raspberry with white bold text, in both modes.
  - Icon buttons have no fill until hovered.
  - The initials in the top bar are a 36px Cerulean circle, which opens the menu.
- **Menus and the search results** are floating panels: `--panel`, 12px corners, the floating shadow, and dark mode's edge (decision 8). Their rows are 36 to 40px tall, with `--tint` on the highlighted one.
- **Table rows** are 44px tall, with `--line` dividers.

### Charts

- **Every color comes from a token,** so the charts follow the mode.
- **Gridlines** are horizontal and faint (`--line`), with no chart border and no 3D.
- **Axes** have 12px muted labels and shortened money, such as `$40k`, and `--axis` lines.
- **Tooltips** are `--panel` surfaces with the exact amount and count, with dark mode's edge.
- **The revenue line** is Sea Green, 2.5px, with a flat light fill below at most. It uses no gradient. Its dots are ringed in the panel color.
- **The bar chart** shows won in Sea Green and lost in the Lost color: Sea Mist, or dim grey in dark mode.
- **Funnel and pipeline bars** use the stage colors. They're plain HTML bars; Recharts draws the line and bar charts.
- **Every chart** has a title that says what it shows, such as "Revenue won, last 12 months".

### Motion

- Most changes take 150 to 200ms.
- A dropped card slides into place, and the totals count to their new value.
- The lifted card isn't tilted, and the cards around a dropped one don't animate their move. The tilt confused keyboard moves between columns, and the neighbours' animation briefly drew a card above its column.
- With the system's reduce-motion setting on, everything changes at once.
- Switching between light and dark mode, by a choice in the menu or when the device switches under System, changes every color at once, with no transition, whatever the reduce-motion setting.

### Words

Plain business English, short labels, sentence case and no exclamation marks.

- **Buttons:** Add organization, Add contact, Add deal, Log activity, Save, Cancel, Delete, Edit, Mark done, Sign in, Sign out.
- **The menu's theme choices:** Light, Dark, System.
- **Placeholders:** "Search organizations, contacts and deals".
- **Who:** "Added by Priya Shah.", "Last changed by Tom Becker.", "Added with the sample data."
- **Messages:** "Deal added", "Changes saved", "Contact deleted", "Activity logged".
- **Empty states:** "No activity yet. Log a call, email or note to start the timeline.", "No deals at this stage." and No organizations, contacts or deals match "harbor".
- **Errors** say what to do: "Enter a value in US dollars", "Pick an organization", "Enter your email", "That email and password don't match an account.", "Your session has ended. Sign in again."

## Design reference

The shell and dashboard follow mockup A (`docs/mockups/a-dashboard.png`), and the board follows mockup C (`docs/mockups/c-pipeline.png`), inside A's shell. `docs/mockups/` also holds mockup B and the HTML behind each one, with the sample data (`mockup.js`) and brand tokens (`tokens.css`) they share. A's dashboard was chosen because the four figures sit across the top as separate tiles and the revenue chart is the largest thing on the page. C's board was chosen because it looks less busy than the others.

The mockups are all light mode. Dark mode has no mockup: it's the same layouts with the dark tokens, under the rules in Color tokens and decision 8. Wherever the notes on each screen say white, dark mode has black. Those notes are with their areas: the shell's in `shell.md`, the dashboard's in `dashboard.md` and the board's in `pipeline.md`.

The sign-in screen, the top bar, the menu and the search results have no mockup either. They're built from the tokens and the rules in this file, as `auth.md`, `shell.md` and `search.md` describe them.
