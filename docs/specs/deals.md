# Spec: Deals

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers deals: decisions 3, 4 and 7, stage changes, the deal page, the `deals` and `stage_changes` tables and their API. The Deals table, the deal form and the delete dialog are in `records.md`, the board and moving a card are in `pipeline.md`, the deal's timeline is in `activities.md`, and who added and changed it is in `auth.md`.

## Decisions

3\. **A deal's main contact.** The main contact must be one of the deal organization's contacts, so an organization's timeline and its contacts' timelines tell the same story. Changing a deal's organization clears a main contact who doesn't belong to the new one. If a contact later moves to another organization, their deals keep them as main contact, and re-picking the deal's own organization in its form keeps them too.

4\. **Correcting a closed deal.** Moving a deal to Won or Lost sets its close date to that day. The close date can still be changed afterwards in the deal's form, for a deal won last week and only recorded today. A close date picked in the form along with the new stage is used as it is, even when it's the saved one. Probability is fixed at 100% for Won and 0% for Lost and can't be set by hand. A closed deal can be moved back to an open stage. It takes that stage's probability and keeps its close date, so it shows as late until the date is changed.

7\. **The Deals table's filter.** The Deals table holds a year of closed deals beside the open ones, so it has a filter like the contacts' status filter: Open, Won, Lost and All, each with its count. It opens on Open, sorted by close date, soonest first, so late deals sit at the top. A search that finds nothing in the chosen filter, while some deal outside it matches, offers to search all deals.

### Smaller rules

- **Stage-change entries** can't be edited or deleted. They go when their deal goes.
- **Changing the stage in the deal's form** fills in the new stage's probability, and for Won or Lost today's date, as soon as the stage is picked. You see both before saving, and can change the close date, and for an open stage the probability, before saving.
- **A deal can be added straight into Won or Lost,** to record a sale after the fact. It gets 100% or 0% and today's date, which can be changed.
- **Values are whole US dollars,** from $0 to $10,000,000. Probability is a whole number from 0 to 100.

---

# Part 1: Requirements

## Stage changes

A deal's stage changes when its card is dragged to another column, or when its stage is changed in its form. Either way:

1. Its probability becomes the new stage's usual probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% or Lost 0%. A probability set by hand stays until the stage changes. In the form you can override the new stage's probability before saving, for an open stage only.
2. Moving to Won or Lost sets the close date to today, unless the form gives another (decision 4).
3. An entry such as "Moved from Proposal to Negotiation" is added to the deal's timeline, dated now, with who moved the deal. It also shows in the dashboard's recent activity.
4. The deal takes its place in the new column: where it was dropped, or at the top when it was changed in the form.

Dragging a card within its own column only changes its place. It adds no entry.

## Record pages

- **Deal.**
  - The header shows the name, organization (a link), stage and the Late label when late, with Edit and Delete.
  - Who added it and who last changed it, under the header (`auth.md`).
  - Figures: value, probability, expected revenue and close date.
  - The main contact, as a link.
  - A row of the six stages showing how far it has come. This is for display only.
  - Log activity, and the timeline.

---

# Part 2: Design

## Data model

Every table also has `id`, `created_at` and `updated_at`. The indexes and check constraints are in `architecture.md`.

**deals**

| Column | Type | Notes |
|---|---|---|
| name | text, required | |
| organization_id | integer, required | refers to organizations |
| contact_id | integer | refers to contacts; the main contact |
| stage | text, required | `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost` |
| value | integer, required | whole US dollars, 0 to 10,000,000 |
| probability | integer, required | 0 to 100 |
| close_date | date, required | expected, or actual once closed |
| position | integer, required | place in its stage's column, 0 at the top |
| created_by | text | refers to people; who added it; empty for the sample data |
| updated_by | text | refers to people; who last changed it (decision 9); empty until someone does |

**stage_changes**

| Column | Type | Notes |
|---|---|---|
| deal_id | integer, required | refers to deals |
| from_stage | text, required | |
| to_stage | text, required | |
| changed_at | datetime, required | |
| changed_by | text | refers to people; who moved the deal; empty for the sample data |

## Backend rules

- **Updating a deal** with a new stage applies the same rules as moving a deal (`pipeline.md`) and puts the deal at the top of its new column. If the request also gives a probability for an open stage, that probability is used. For Won and Lost the probability is always 100 or 0. A close date sent with the new stage is used as it is; without one, Won and Lost take today. The stage change's `changed_by` and the deal's `updated_by` are the person who saved the form.
- **The main contact** must belong to the deal's organization. A request that breaks this is refused with a clear message.

## API

Paths are under `/api`. Every route needs the signed-in person's token. The rest of the API, and its errors, are in `architecture.md`.

| Method and path | What it does |
|---|---|
| `GET /deals`, `POST /deals` | All deals; add one |
| `GET`, `PATCH`, `DELETE /deals/{id}` | One deal, with its organization and main contact, and who added and last changed it |
