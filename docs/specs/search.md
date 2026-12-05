# Spec: Search

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers the search box in the top bar, which finds any organization, contact or deal by name. The top bar itself is in `shell.md`, and each table's own search box is in `records.md`.

## Decisions

### Smaller rules

- **Search looks at names only:** an organization's, a contact's and a deal's. Each table's own search box still matches any text shown in its rows.
- **Matching** finds the typed text anywhere in a name and ignores case, for every letter, not only A to Z. `%` and `_` match themselves.
- **It searches the whole team's records,** whoever added them.

### Worth knowing

- **SQLite's own `lower()` only folds A to Z,** while Postgres folds every letter. So the backend gives each SQLite connection a `lower()` that folds every letter, and search compares `lower(name)` with the lowered text on both databases. That's what keeps the tests, which run on SQLite, true to Postgres.

---

# Part 1: Requirements

## Search

- **The box** is in the top bar on every page, with the placeholder "Search organizations, contacts and deals".
- **Results** show under the box as you type, from the second character, grouped as Organizations, Contacts and Deals, at most 5 of each. A group without matches is left out.
  - An organization shows its name and industry.
  - A contact shows their name, their organization and their status.
  - A deal shows its name, its organization and its stage.
- **Order.** In each group, names that start with the typed text come first, then the rest, each A to Z.
- **Opening a result.** Clicking it, or Enter on the highlighted one, opens its record page and clears the box. Up and Down move the highlight, which starts on the first result. Escape closes the results, and a second Escape clears the box.
- **Nothing found:** No organizations, contacts or deals match "harbor".
- **While typing,** the last results stay until the next ones arrive, and a slower, older reply never replaces a newer one. A new search, such as one typed after the box was cleared, doesn't show the last one's results while it waits.

---

# Part 2: Design

## Backend rules

- **Search** trims the text. Under two characters it returns three empty lists. Otherwise it matches `lower(name)` against the lowered text with `LIKE`, escaping `%`, `_` and the escape character, in one query per kind. Python then puts the matches in the order above and keeps 5 of each, because Postgres and SQLite can sort `lower(name)` differently.
- **No index.** At full volume a search reads at most 2,000 contact names, which is quick enough without one.

## API

Paths are under `/api`. Every route needs the signed-in person's token. The rest of the API, and its errors, are in `architecture.md`.

| Method and path | What it does |
|---|---|
| `GET /search?q=harbor` | Up to 5 organizations (id, name, industry), contacts (id, name, organization name, status) and deals (id, name, organization name, stage) whose names contain the text |

## Frontend

- **The search box** is a cmdk list inside a Radix popover, like the pickers. It sends a request 150ms after the last key. TanStack Query keys each search by its text and keeps the last results on screen while the next ones load.
- **SearchBox** is one of the shared components, in the top bar.

## Screens

- **The box** is 400px wide and 40px tall, styled like the other inputs, with Lucide's Search icon in `--ink-muted` at its left.
- **The results** sit in a floating panel under the box, as wide as the box, with the floating shadow and dark mode's edge (decision 8).
  - Group headings are 12px, 600, in `--ink-muted`.
  - Each result is a 40px row with its kind's icon, the same one the sidebar uses for its section, then the name, then its details in `--ink-muted`. The contact's status and the deal's stage are chips. The name keeps its space: a long organization name or industry is cut short first, down to a few letters, and only then the name, each with an ellipsis. The chip always shows whole.
  - The highlighted row is filled with `--tint`.
- **The empty message** is in Instrument Serif italic, like the other empty states.
