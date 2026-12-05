# Spec: Pipeline

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers the board: its columns, cards, dragging and keyboard moves, positions, moving a deal, and its design reference. What a stage change does is in `deals.md`.

## Decisions

### Smaller rules

- **New deals go to the top of their column.** So does a deal whose stage is changed in its form. A dragged card goes where it's dropped.

### Worth knowing

- **Testing drag-and-drop.** The drag-and-drop library listens for real pointer movement, so the end-to-end tests drag with mouse steps rather than a single jump. This is the riskiest part of the test suite.

---

# Part 1: Requirements

## Pipeline

- **Columns.** One column per stage, in order: New, Qualified, Proposal, Negotiation, Won, Lost.
- **Won and Lost.** These two columns show the deals closed in the last 30 days. Older closed deals are in the Deals table and on the dashboard. The column header says so: "Last 30 days".
- **The board's header** shows the open deals' count, total value and expected revenue.
- **Column headers.** An open column's header shows its count, total value and expected revenue. A Won or Lost column's header shows its count and total value.
- **Cards** show:
  - the deal's name and organization
  - its value
  - its probability
  - its close date
  - its main contact's initials
  - a Late label in Raspberry when it's late

  Clicking a card opens the deal, and so does Enter on a focused card.
- **Dragging.** A card can be dragged to any place in any column. A drag starts only after 5 pixels of movement, so a click still opens the deal. While a card is dragged, a gap shows where it'll land, and it stays where it's dropped, after a refresh too. All the totals change the moment the card is dropped, before the server replies.
- **Keyboard.** Space picks a card up, the arrow keys move it, Space drops it and Escape cancels.
- **Quick moves.** Moves made in quick succession are saved one at a time, in order, and each card lands where it was dropped. If a save fails, that card goes back, the other moves stay, and a message says why.
- **Adding.** Each column header has an add button that opens Add deal at that stage. The new deal appears at the top of the column.
- **Scrolling.** The board fits the window's height, and each column scrolls on its own.
- **Empty column:** "No deals at this stage."

---

# Part 2: Design

## Conventions

Both ends follow these.

- **Positions.** Moving a card renumbers the columns it left and joined, from 0 at the top, with no gaps. New deals, and deals whose stage is changed in the form, go to position 0.

## Backend rules

- **Moving a deal** (`POST /api/deals/{id}/move`, with the stage and the id of the card it was dropped before, or none for the bottom):
  1. Apply the stage-change rules in `deals.md` (Stage changes). The stage change's `changed_by`, and the moved deal's `updated_by`, are the person who moved it.
  2. Renumber the positions in the columns it left and joined.

  Using the next card's id, not a number, keeps this right when the Won and Lost columns hide older cards.
- **Renumbering** the other cards isn't a change to them (decision 9), so their `updated_by` stays as it was.
- **Changes to card places at the same time.** Moving a deal, adding one, deleting one and changing its stage in its form each hold the whole board until the change is saved, so two people's changes are saved one after the other and positions never repeat or skip. On Postgres that's an advisory lock held for the transaction. Locking the deals' rows wouldn't do, because an empty column has none to lock. SQLite needs nothing more: every save holds its write lock from the start (`running.md`).

## API

Paths are under `/api`. Every route needs the signed-in person's token. The rest of the API, and its errors, are in `architecture.md`.

| Method and path | What it does |
|---|---|
| `POST /deals/{id}/move` | Move to a stage and place |
| `GET /pipeline` | The open deals and the deals closed in the last 30 days, in column order |

## Frontend

- **The board** uses dnd-kit's sortable pattern across several columns, with a `DragOverlay` carrying the lifted card. The column-moving logic and the totals live in `lib/board.ts`, a plain function with unit tests.

## Screens

- **Pipeline.** The board's totals in the page header, then six columns across the full width, each a `--tint` lane of cards in the panel color.

## Design reference

The mockups, and why they were chosen, are in `design.md`.

**The board, from C:**

- The page header gives the totals as a sentence in the serif: "70 open deals worth $2,728,000, with $1,040,300 expected."
- Six `--tint` lanes sit straight on the page background, with no surrounding panel.
- **Column headers:** a stage dot, the stage name in the serif at 22px, the count and an add button. Under them are the column's total value and its expected revenue. Won and Lost show "Last 30 days" instead of expected revenue.
- **Cards,** top to bottom:
  - the organization, small and muted
  - the deal name
  - the value at 17px in JetBrains Mono
  - the probability as a thin bar in the stage color, with the percentage beside it
  - the close date, with the Late label when late, and the main contact's initials

**Where they meet:** the app has one shell, so the board uses A's white sidebar. C's sidebar on the page background isn't used, which puts the board 8px further right than in C. The top bar (`shell.md`) puts it 64px lower.
