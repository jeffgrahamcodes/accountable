# Spec: Activities and timelines

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers activities and timelines: logging, editing and marking follow-ups done, what each timeline includes and its order, the `activities` table and their API. The activity form and delete dialog are in `records.md`, stage changes are in `deals.md`, follow-ups on the dashboard are in `dashboard.md`, and who logged and changed each one is in `auth.md`.

## Decisions

### Smaller rules

- **An activity belongs to exactly one contact or one deal,** the one it was logged from, and stays there. The rolled-up timelines show it on the related records.
- **Rolled-up timelines follow today's links.** A contact's timeline shows the whole history of each deal they're the main contact for now. An organization's timeline shows the activities on its contacts and the activities and stage changes on its deals, each entry once.
- **Creating a record adds no timeline entry.** A new deal's first entry is its first stage change.

---

# Part 1: Requirements

## Activities and timelines

- **Logging.** Contact and deal pages have a Log activity box above the timeline. It has a type (Note, Call or Email), a description, a date and time that defaults to now, and an optional follow-up date. Until the date and time is changed by hand, it keeps up with the clock, and the activity is saved at the moment Log activity is pressed, to the second, so it sorts above a stage change made just before.
- **Editing and deleting.** Each activity in a timeline has Edit and Delete. Editing can change everything except the record it belongs to and who logged it.
- **Done.** A follow-up has a checkbox to mark it done, both in timelines and on the dashboard. Unchecking it in a timeline makes it a follow-up again. Either way the screen changes at once, and goes back if the save fails.
- **Order.** Timelines show entries newest first by their date and time, and show every entry, with no paging.
- **What an entry shows.**
  - An activity shows its type icon, description, time and who logged it. If it has a follow-up, it shows the follow-up date, marked overdue, due or done.
  - A stage change shows "Moved from X to Y" with the two stage colors, its time and who moved the deal.
  - An entry from the sample data shows no name (decision 9).
- **What each timeline includes.**
  - A deal's timeline has its own activities and stage changes.
  - A contact's timeline has their own activities, plus the activities and stage changes of the deals they're the main contact for.
  - An organization's timeline has its contacts' activities, plus its deals' activities and stage changes.
  - In a rolled-up timeline, each entry says which record it's on, such as "on Harbor Point: annual subscription" or "with Dana Ruiz", as a link.
- **Empty.** A timeline with no entries says: "No activity yet. Log a call, email or note to start the timeline."

---

# Part 2: Design

## Conventions

Both ends follow these.

- **Timeline order.** Entries are newest first by their time. Ties go to the entry saved later (by `created_at`, then id). So a deal moved and then an activity logged at the same instant show the activity on top.

## Data model

Every table also has `id`, `created_at` and `updated_at`. The indexes and check constraints are in `architecture.md`.

**activities**

| Column | Type | Notes |
|---|---|---|
| type | text, required | `note`, `call` or `email` |
| contact_id | integer | exactly one of contact_id and deal_id is set |
| deal_id | integer | |
| description | text, required | |
| occurred_at | datetime, required | |
| follow_up_date | date | |
| done | boolean, required | false by default |
| created_by | text | refers to people; who added it; empty for the sample data |
| updated_by | text | refers to people; who last changed it (decision 9); empty until someone does |

## Backend rules

- **Timelines** merge activities and stage changes into one list, newest first. Each entry carries the record it's on, and the name of who logged it or moved the deal (`auth.md`).

## API

Paths are under `/api`. Every route needs the signed-in person's token. The rest of the API, and its errors, are in `architecture.md`.

| Method and path | What it does |
|---|---|
| `GET /organizations/{id}/timeline` | Its combined timeline |
| `GET /contacts/{id}/timeline` | Their rolled-up timeline |
| `GET /deals/{id}/timeline` | Its timeline |
| `POST /activities` | Log an activity on a contact or a deal |
| `PATCH`, `DELETE /activities/{id}` | Edit an activity, including marking it done, or delete it |
