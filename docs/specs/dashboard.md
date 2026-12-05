# Spec: Dashboard

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers the dashboard: its figures and charts, the funnel (decision 2), follow-ups and recent activity, and its design reference. The charts' look is in `design.md`.

## Decisions

2\. **What the funnel measures.** "How much value reaches each stage" could mean (a) the value of the open deals sitting at each stage now, or (b) the value of the deals that got at least as far as each stage. The funnel is (b), because only (b) narrows like a funnel and ends at Won, and the stage-change entries make it possible. It covers the open deals and the deals closed in the last 12 months. A deal that skipped a stage counts as having passed it, and a lost deal counts up to the stage it was lost from. The value at each open stage, reading (a), appears on the dashboard separately as the open pipeline.

---

# Part 1: Requirements

## Dashboard

Everything on the dashboard comes from the whole team's data, not only yours, and updates whenever the data changes, such as after a deal is marked won or a follow-up is added.

- **Summary line.** In the accent serif, for example: "Wednesday, December 3. 4 follow-ups overdue, 6 due this week."
- **Four figures:**
  - Open pipeline: the open deals' total value and count.
  - Expected revenue: the open deals' expected revenue.
  - Won this month: the value and count of the deals won this month.
  - Win rate: deals won as a share of deals closed in the last 12 months, with "18 of 47 closed".
- **Revenue won (line chart).** Revenue won per month over the last 12 months, with the month and the exact amount on hover.
- **Deals won and lost (bar chart).** The number of deals won and lost per month over the last 12 months, side by side.
- **Funnel.** For each stage from New to Won, the value and count of the deals that reached it, as narrowing bars, with each bar's share of the first. It covers the open deals and the deals closed in the last 12 months (decision 2).
- **Open pipeline (the pipeline visual).** One bar split by open stage in the stage colors. Beside it is each stage's value, count and expected revenue. Clicking it opens the board.
- **Follow-ups.** Grouped as Overdue, Today and Next 7 days, oldest first. Each shows its description, its record (a link), its date and a checkbox to mark it done. A follow-up marked done leaves the list at once, and comes back if the save fails. If there are none: "No follow-ups due in the next 7 days."
- **Recent activity.** The 10 newest timeline entries dated now or earlier, across every record, each with a link to its record and who logged it or moved the deal (`auth.md`).

---

# Part 2: Design

## Conventions

Both ends follow these.

- **Funnel stage reached** (decision 2):
  - An open deal reached its current stage. A won deal reached Won.
  - A lost deal reached the stage it was lost from: the `from_stage` of its latest move to Lost. A deal created straight into Lost has no stage change, so it counts as reaching New.
  - A deal counts at every stage up to the one it reached, so a skipped stage counts as passed.
  - Only open deals and deals closed in the last 12 months are counted.

## API

Paths are under `/api`. Every route needs the signed-in person's token. The rest of the API, and its errors, are in `architecture.md`.

| Method and path | What it does |
|---|---|
| `GET /dashboard` | Every dashboard figure in one reply |

## Screens

- **Dashboard.** The summary line and the four figures across the top. Below them, the revenue line and the follow-ups side by side. Then the bar chart, the funnel and the open pipeline. Then recent activity.

## Design reference

The mockups, and why they were chosen, are in `design.md`.

**The dashboard, from A:** the top bar (`shell.md`) puts everything 64px lower than in A.

- The layout, top to bottom:
  - The page title with Add deal, then the summary line under it.
  - The four figures as separate white tiles.
  - The revenue line, 8 of 12 columns wide, beside the follow-ups, 4 of 12. Both panels are 420px tall, and the follow-ups list scrolls inside its panel.
  - The bar chart, the funnel and the open pipeline in a row of three.
  - Recent activity across the full width, in two columns of five.
- **Revenue line:** a light flat fill. The highest month is labelled with its amount. The current month is dashed and labelled "so far", because it's incomplete, and the panel says so.
- **Funnel:** left-aligned bars in the stage colors. Above each bar are the stage, its count and its value, and each bar's share of the first sits at its end.
- **Open pipeline:** a 28px bar split by stage, with each stage's share printed inside. Under it, a table of stage, deals, value and expected revenue, with an All open total. An Open the board link goes to the board.
