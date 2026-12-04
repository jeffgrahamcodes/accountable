# Status

## Plan: done

`docs/intent.md` is agreed. The interview settled deletes (linked records are kept and unlinked, and an organization with deals can't be deleted), which links are required, rolled-up timelines, the close date set on Won or Lost, the stage probabilities, the board's Won and Lost columns, the dashboard's 12-month period and 7-day follow-up window, the sample data's business and the data volume.

## Design: done

`docs/spec.md` is agreed: requirements in Part 1, design in Part 2, and the concerns at the top settled, with every recommendation taken.

Three mockups of the dashboard and the pipeline are in `docs/mockups/`, each as HTML with a screenshot beside it at 1440 wide. They share one set of sample data (`mockup.js`) and the brand tokens (`tokens.css`).

- **A** (`a-*`): white sidebar, roomy, in the spec's order. Revenue line with a light fill, follow-ups beside it, then bars, funnel and pipeline in a row, recent activity across the bottom. Serif only for the tagline and summary line.
- **B** (`b-*`): Midnight sidebar, dense. The whole dashboard fits one 1440 by 900 screen, with follow-ups and recent activity scrolling in a right-hand column. The board shows a card mid-drag with the gap where it'll land.
- **C** (`c-*`): sidebar on the page background, serif used most: a large summary headline, serif panel titles and a sentence of board totals. Follow-ups run down the right like an agenda; the funnel's bars are joined by connectors; cards show probability as a meter.

Chosen: mockup A's dashboard and mockup C's pipeline, with the board inside A's shell. See "Chosen design" in `docs/spec.md`.

## Build: in progress

`docs/plan.md` is written: the files that change, the order of work in nine phases, the risks and the tests that prove it works. Nothing is built yet.

Next: question the plan until another engineer could build from it alone, then implement it in a fresh session.
