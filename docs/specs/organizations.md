# Spec: Organizations

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers organizations: their rules, their page, their table in the data model and their API. Their table, form and delete dialog are in `records.md`, their timeline is in `activities.md`, and who added and changed them is in `auth.md`.

## Decisions

### Smaller rules

- **Organization pages don't log activities.** Activities are logged on a contact or a deal. An organization page offers Add contact and Add deal, with the organization already filled in.
- **Organization names are unique,** ignoring case, so pickers are never ambiguous. Contact and deal names can repeat.
- **Industry is free text,** with suggestions from the industries already used.
- **Websites** open in a new tab. `https://` is added when no scheme is given, and only `http` and `https` links are allowed.

---

# Part 1: Requirements

## Record pages

- **Organization.**
  - The header shows the name, industry and website, with Edit and Delete.
  - Who added it and who last changed it, under the header (`auth.md`).
  - Figures: open deals, open value, expected revenue and revenue won in the last 12 months.
  - Its notes.
  - Its contacts as a short table, with Add contact.
  - Its deals as a short table with stage and value, with Add deal.
  - Its combined timeline.

---

# Part 2: Design

## Data model

Every table also has `id`, `created_at` and `updated_at`. The indexes and check constraints are in `architecture.md`.

**organizations**

| Column | Type | Notes |
|---|---|---|
| name | text, required | unique, ignoring case |
| website | text | |
| industry | text | |
| notes | text | |
| created_by | text | refers to people; who added it; empty for the sample data |
| updated_by | text | refers to people; who last changed it (decision 9); empty until someone does |

## API

Paths are under `/api`. Every route needs the signed-in person's token. The rest of the API, and its errors, are in `architecture.md`.

| Method and path | What it does |
|---|---|
| `GET /organizations` | All organizations with their counts and open value |
| `POST /organizations` | Add one |
| `GET /organizations/{id}` | One, with its figures, contacts and deals, and who added and last changed it |
| `PATCH /organizations/{id}` | Edit one |
| `DELETE /organizations/{id}` | Delete one, or 409 with the deal count |
