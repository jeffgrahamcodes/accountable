# Spec: Records

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers what organizations, contacts and deals share: their tables, adding and editing (activities too), deleting, the lists' figures, and the layout of the tables and record pages. Each record's own rules and page are in `organizations.md`, `contacts.md` and `deals.md`, activities are in `activities.md`, and who added and changed each record is in `auth.md`. The top bar's search, which finds any record by name, is in `search.md`.

## Decisions

### Smaller rules

- **Required fields:** an organization's name, a contact's name, a deal's name, organization, stage, value and close date, and an activity's type, description and date. Everything else is optional.

---

# Part 1: Requirements

## Tables

Organizations, Contacts and Deals each have a table.

| Table | Columns | Default order |
|---|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open value | Name, A to Z |
| Contacts | Name, Organization, Job title, Email, Phone, Status | Name, A to Z |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Close date | Close date, soonest first |

- **Count.** The table's heading shows how many records it's showing, such as "142 contacts".
- **Search.** One search box per table. It filters as you type, ignores case, and matches any text shown in the row, including stage and status names.
- **Filters.** Contacts filter by status: All, Lead, Qualified, Customer. Deals filter by Open, Won, Lost and All, opening on Open (decision 7). Each filter option shows its count.
- **Sort.** Clicking a column heading sorts by it. A second click reverses the order, and a third goes back to the default.
- **Every record shows.** There's no paging, and the table scrolls with its headings fixed.
- **Rows.** Clicking a row opens the record's page. Each row has Edit and Delete. Email addresses are mailto links to exactly that address, with characters such as `?` kept as part of it. Websites open in a new tab.
- **Late deals** show their close date in Raspberry with a Late label.
- **Add.** Each table has an Add button: Add organization, Add contact, Add deal.
- **Empty states.** A search with no matches says so, such as: No contacts match "harbor". On the Deals table it also offers to search all deals, when a deal outside the chosen filter matches.

## Adding and editing

Adding and editing happen in a dialog over the current page, with the same fields for both.

| Record | Fields |
|---|---|
| Organization | Name\*, Website, Industry, Notes |
| Contact | Name\*, Email, Phone, Job title, Organization, Status\* (defaults to Lead) |
| Deal | Name\*, Organization\*, Main contact, Stage\* (defaults to New), Value\*, Probability, Close date\* |
| Activity | Type\* (Note, Call or Email), Description\*, Date and time\* (defaults to now), Follow-up date |

\* required

- **Pickers.** The organization and main contact are picked from searchable lists. The main contact list shows only the chosen organization's contacts, and is empty until an organization is picked.
- **Filled in from context.** Opened from a record page, the form fills in what it can. Add deal on an organization fills in the organization. On a contact it fills in the organization and the main contact. Add in a pipeline column fills in the stage. Add contact always starts at Lead, whatever the Contacts table's filter shows.
- **Deal defaults.** A new deal's probability is its stage's usual probability. Its close date is empty for an open stage and today for Won or Lost.
- **Value.** The value field accepts `48500`, `48,500` or `$48,500`, and saves whole dollars.
- **Errors.** Mistakes show beside the field when you save, such as "Enter a name" or "Enter a valid email address". Nothing is saved until they're fixed. A duplicate organization name is caught before anything is sent.
- **Saving.** The dialog closes and the change shows straight away. A short message confirms it, such as "Contact added". Escape or Cancel closes the dialog without saving.

## Deleting

Delete always asks first, in a dialog that says what happens to the linked records. The counts are real, and a line is left out when its count is zero.

| Deleting | Dialog |
|---|---|
| An organization with deals | "Harbor Point Logistics has 4 deals. Move them to another organization or delete them first, then delete Harbor Point Logistics." Only a Close button. |
| An organization without deals | "Delete Harbor Point Logistics? Its 3 contacts will be kept, with no organization." |
| A contact | "Delete Dana Ruiz? Their 2 deals will be kept, with no main contact. Their 6 activities will be deleted." |
| A deal | "Delete Harbor Point: annual subscription? Its 5 activities and 3 stage changes will be deleted." |
| An activity | "Delete this call from Dec 2?" |

Every delete dialog also says "This can't be undone." Its button reads Delete, and focus starts on Cancel. For an organization with deals, focus is on Close, and stays there when the counts arrive. Deleting a record from its own page goes back to its table.

---

# Part 2: Design

## Conventions

Both ends follow these.

- **Delete dialogs** fetch the record when they open, to get the real counts of linked records. The lists stay lean.

## Backend rules

- **Deleting:**
  - An organization: refused with 409 and the deal count if it has deals. Otherwise its contacts are unlinked and it's deleted.
  - A contact: their deals are unlinked, their activities deleted, then the contact.
  - A deal: its activities and stage changes are deleted, then the deal.
- **Lists** include what tables and dialogs need, worked out in one query each, with no query per row:
  - For organizations: contact count, deal count, open deal count and open value.
  - For contacts: organization name, deal count and activity count.
  - For deals: organization and contact names, expected revenue and whether it's late.
- **Single records** include the counts the delete dialogs need: an organization's contacts and deals, a contact's deals and activities, and a deal's activities and stage changes. They also include who added them and who last changed them (`auth.md`).

## Frontend

- **Table rows** open their record on click, without being wrapped in a link, because a link inside a link is invalid. Clicks on a row's own links and buttons don't open the record.
- **The value field, pickers and forms** mirror the backend's checks in `lib/validation.ts`.

## Screens

- **Tables.** One white panel (black in dark mode) with the search box, the filter and the count above the rows, and the Add button in the page header.
- **Record pages.** The header with actions, and who added and last changed the record under it, then two columns: details, figures and linked records on the left, and Log activity with the timeline on the right.
