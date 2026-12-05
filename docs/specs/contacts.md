# Spec: Contacts

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers contacts: their rules, their page, their table in the data model and their API. Their table, status filter, form and delete dialog are in `records.md`, their timeline is in `activities.md`, and who added and changed them is in `auth.md`.

## Decisions

### Smaller rules

- **A contact has one Name field,** not first and last names.

---

# Part 1: Requirements

## Record pages

- **Contact.**
  - The header shows the name, job title, organization (a link) and status, with Edit and Delete.
  - Who added it and who last changed it, under the header (`auth.md`).
  - Email (a mailto link) and phone.
  - The deals they're the main contact for, with Add deal.
  - Log activity, and the rolled-up timeline.

---

# Part 2: Design

## Data model

Every table also has `id`, `created_at` and `updated_at`. The indexes and check constraints are in `architecture.md`.

**contacts**

| Column | Type | Notes |
|---|---|---|
| name | text, required | |
| email | text | |
| phone | text | |
| job_title | text | |
| organization_id | integer | refers to organizations; empty for no organization |
| status | text, required | `lead`, `qualified` or `customer` |
| created_by | text | refers to people; who added it; empty for the sample data |
| updated_by | text | refers to people; who last changed it (decision 9); empty until someone does |

## API

Paths are under `/api`. Every route needs the signed-in person's token. The rest of the API, and its errors, are in `architecture.md`.

| Method and path | What it does |
|---|---|
| `GET /contacts`, `POST /contacts` | All contacts; add one |
| `GET`, `PATCH`, `DELETE /contacts/{id}` | One contact, with their organization and deals, and who added and last changed them |
