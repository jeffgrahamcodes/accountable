# Spec: the Accountable MVP

`docs/intent.md` says what we're building and why. This spec says exactly what the MVP does (Part 1) and how it's built and how it looks (Part 2). It follows the brand skill in `.claude/skills/brand/`.

## Concerns

### Decided

These were open questions. Each was settled by taking the recommendation.

1. **Stage colors.** The brand gives its colors in order (Sea Green, Marigold, Coral, then Cerulean, then Raspberry) and names pipeline stages as an example. There are six stages, though, and taking the order literally makes New green and Won Raspberry, the alert color. **Decided:** put meaning first and still use only brand colors: New Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green, Lost grey (Sea Mist). Raspberry is then kept for alerts only: late deals and overdue follow-ups.
2. **What the funnel measures.** "How much value reaches each stage" can mean (a) the value of the open deals sitting at each stage now, or (b) the value of the deals that got at least as far as each stage. Only (b) narrows like a funnel and ends at Won, and the stage-change entries make it possible. **Decided:** (b), covering the open deals and the deals closed in the last 12 months. A deal that skipped a stage counts as having passed it, and a lost deal counts up to the stage it was lost from. The value at each open stage, which is reading (a), appears on the dashboard separately as the pipeline visual.
3. **A deal's main contact.** Nothing in the intent stops a deal's main contact working for a different organization from the deal. **Decided:** the main contact must be one of the deal organization's contacts, so an organization's timeline and its contacts' timelines tell the same story. Changing a deal's organization clears a main contact who doesn't belong to the new one. If a contact later moves to another organization, their deals keep them as main contact.
4. **Correcting a closed deal.** Moving a deal to Won or Lost sets its close date to that day. **Decided:** the close date can still be changed afterwards in the deal's form, for a deal won last week and only recorded today. Probability is fixed at 100% for Won and 0% for Lost and can't be set by hand. A closed deal can be moved back to an open stage. It takes that stage's probability and keeps its close date, so it shows as late until the date is changed.
5. **How much sample data.** The intent's volume (500 organizations, 2,000 contacts, 1,000 deals, 10,000 activities) is a speed target, and more than one salesperson's year. **Decided:** the sample data is one realistic book of business, about 60 organizations, 180 contacts, 200 deals and 1,200 activities. A separate full-volume data set, made the same way, is used only by a test that proves the app stays quick.
6. **The one command.** Someone non-technical has to install Node.js and uv once before anything runs. **Decided:** `docs/STATUS.md` lists those two installs and then one command, `npm run dev`. On its first run it installs the npm and Python packages it needs, then starts the app and opens the dashboard in the default browser. Later runs skip the installs.
7. **The Deals table's filter.** The Deals table will hold a year of closed deals beside the open ones. **Decided:** give it a filter like the contacts' status filter: Open, Won, Lost and All, each with its count. It opens on Open, sorted by close date, soonest first, so late deals sit at the top. A search that finds nothing in the chosen filter offers to search all deals.

### Calls made where the intent was silent

These stand unless you change them.

- **Today** is the computer's local date and time zone. Overdue follow-ups, late deals, this month, the last 30 days, the last 12 months and the close date on Won or Lost all use it.
- **The sample data ages.** It's dated relative to the day it's made, so a follow-up due tomorrow is overdue next week. `npm run seed` brings it back to the present. The tests fix today to a known date.
- **An activity belongs to exactly one contact or one deal,** the one it was logged from, and stays there. The rolled-up timelines show it on the related records.
- **Rolled-up timelines follow today's links.** A contact's timeline shows the whole history of each deal they're the main contact for now. An organization's timeline shows the activities on its contacts and the activities and stage changes on its deals, each entry once.
- **Organization pages don't log activities.** Activities are logged on a contact or a deal, as the intent says. An organization page offers Add contact and Add deal, with the organization already filled in.
- **Stage-change entries** can't be edited or deleted. They go when their deal goes.
- **Creating a record adds no timeline entry.** A new deal's first entry is its first stage change.
- **New deals go to the top of their column.** So does a deal whose stage is changed in its form. A dragged card goes where it's dropped.
- **Changing the stage in the deal's form** fills in the new stage's probability, and for Won or Lost today's date, as soon as the stage is picked. You see both before saving, and for an open stage you can change the probability before saving.
- **A deal can be added straight into Won or Lost,** to record a sale after the fact. It gets 100% or 0% and today's date, which can be changed.
- **Required fields:** an organization's name, a contact's name, a deal's name, organization, stage, value and close date, and an activity's type, description and date. Everything else is optional.
- **Organization names are unique,** ignoring case, so pickers are never ambiguous. Contact and deal names can repeat.
- **A contact has one Name field,** not first and last names.
- **Industry is free text,** with suggestions from the industries already used.
- **Values are whole US dollars,** from $0 to $10,000,000. Probability is a whole number from 0 to 100.
- **Money shows as `$48,500`.** The dollar sign is its currency, since everything is in US dollars. Chart axes shorten large amounts to `$1.2M`. Everywhere else shows the full amount.
- **Dates show as `Dec 18, 2026`,** without the year when it's this year on cards and timelines. Timeline times read `Today, 10:30 AM`, `Yesterday, 4:15 PM` or `Nov 28, 2:00 PM`.
- **Websites** open in a new tab. `https://` is added when no scheme is given, and only `http` and `https` links are allowed.
- **The sample data's websites and emails use the reserved `.example` domain,** so no link leads to a real company. All organization and people names are made up.
- **Fonts are bundled with the app,** not loaded from Google Fonts, because it has to work without an internet connection.
- **Two browser tabs:** the last save wins, and the other tab shows it on its next refresh.
- **The dashboard adds a win rate tile** (deals won as a share of deals closed in the last 12 months). The intent leaves the figures to the designer.

### Worth knowing

- **Contrast.** On white, Sea Green (1.9:1), Marigold (1.6:1) and Coral (2.4:1) are too light for text, so text in those colors uses the darker shades under Visual design. White text on Cerulean (4.0:1) and Raspberry (3.6:1), as the brand pairs them, is below the usual 4.5:1 for small text, so those pairings are used only for bold labels and buttons. You chose not to make accessibility a success criterion. This keeps text readable all the same.
- **Speed.** At full volume a table holds up to 2,000 rows and the board a few hundred open cards. Tables draw only the rows on screen. The board is the part most likely to feel slow, so the full-volume test drags a card there.
- **Testing drag-and-drop.** The drag-and-drop library listens for real pointer movement, so the end-to-end tests drag with mouse steps rather than a single jump. This is the riskiest part of the test suite.
- **No raw SQL.** SQLite doesn't enforce foreign keys unless a raw setting is sent on each connection, so the backend applies every delete rule itself, in one transaction, with SQLAlchemy Core. The foreign keys are still declared, ready for Supabase's Postgres later.

---

# Part 1: Requirements

## Terms

- **Open deal:** a deal at New, Qualified, Proposal or Negotiation. **Closed deal:** a deal at Won or Lost.
- **Expected revenue:** a deal's value times its probability. For a group of deals it's the sum over the open ones.
- **Late deal:** an open deal whose close date is before today.
- **Follow-up:** an activity with a follow-up date that isn't marked done. It's **overdue** when the date is before today and **due** when the date is today or in the 7 days after.
- **Timeline entry:** an activity or a stage change.
- **The last 12 months:** this month and the 11 before it.
- **The last 30 days:** today and the 29 days before it.

## App shell

- A sidebar lists the five sections in this order: Dashboard, Organizations, Contacts, Deals, Pipeline. It groups them under Sales, leaving room for the modules a Business OS adds later. The current section is marked.
- The app opens on the dashboard.
- Every section and every record page has its own address, so a refresh keeps your place and the browser's Back button works.
- It's designed for screens 1280 pixels wide and up. Down to 1024 pixels everything still works, and the board scrolls sideways.
- When the backend can't be reached, a message says so: "Can't reach the Accountable server. Check it's still running, then refresh."

## Tables

Organizations, Contacts and Deals each have a table.

| Table | Columns | Default order |
|---|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open value | Name, A to Z |
| Contacts | Name, Organization, Job title, Email, Phone, Status | Name, A to Z |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Close date | Close date, soonest first |

- **Count.** The table's heading shows how many records it's showing, such as "142 contacts".
- **Search.** One search box per table. It filters as you type, ignores case, and matches any text shown in the row, including stage and status names.
- **Filters.** Contacts filter by status: All, Lead, Qualified, Customer. Deals filter by Open, Won, Lost and All, opening on Open. Each filter option shows its count.
- **Sort.** Clicking a column heading sorts by it. A second click reverses the order, and a third goes back to the default.
- **Every record shows.** There's no paging, and the table scrolls with its headings fixed.
- **Rows.** Clicking a row opens the record's page. Each row has Edit and Delete. Email addresses are mailto links, and websites open in a new tab.
- **Late deals** show their close date in Raspberry with a Late label.
- **Add.** Each table has an Add button: Add organization, Add contact, Add deal.
- **Empty states.** A search with no matches says so, such as: No contacts match "harbor".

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
- **Filled in from context.** Opened from a record page, the form fills in what it can. Add deal on an organization fills in the organization. On a contact it fills in the organization and the main contact. Add in a pipeline column fills in the stage.
- **Deal defaults.** A new deal's probability is its stage's usual probability. Its close date is empty for an open stage and today for Won or Lost.
- **Errors.** Mistakes show beside the field when you save, such as "Enter a name" or "Enter a valid email address". Nothing is saved until they're fixed.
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

Every delete dialog also says "This can't be undone." Its button reads Delete, and focus starts on Cancel. Deleting a record from its own page goes back to its table.

## Stage changes

A deal's stage changes when its card is dragged to another column, or when its stage is changed in its form. Either way:

1. Its probability becomes the new stage's usual probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% or Lost 0%. A probability set by hand stays until the stage changes. In the form you can override the new stage's probability before saving, for an open stage only.
2. Moving to Won or Lost sets the close date to today.
3. An entry such as "Moved from Proposal to Negotiation" is added to the deal's timeline, dated now. It also shows in the dashboard's recent activity.
4. The deal takes its place in the new column: where it was dropped, or at the top when it was changed in the form.

Dragging a card within its own column only changes its place. It adds no entry.

## Activities and timelines

- **Logging.** Contact and deal pages have a Log activity box above the timeline. It has a type (Note, Call or Email), a description, a date and time that defaults to now, and an optional follow-up date.
- **Editing and deleting.** Each activity in a timeline has Edit and Delete. Editing can change everything except the record it belongs to.
- **Done.** A follow-up has a checkbox to mark it done, both in timelines and on the dashboard. Unchecking it in a timeline makes it a follow-up again.
- **Order.** Timelines show entries newest first by their date and time, and show every entry, with no paging.
- **What an entry shows.**
  - An activity shows its type icon, description and time. If it has a follow-up, it shows the follow-up date, marked overdue, due or done.
  - A stage change shows "Moved from X to Y" with the two stage colors, and its time.
- **What each timeline includes.**
  - A deal's timeline has its own activities and stage changes.
  - A contact's timeline has their own activities, plus the activities and stage changes of the deals they're the main contact for.
  - An organization's timeline has its contacts' activities, plus its deals' activities and stage changes.
  - In a rolled-up timeline, each entry says which record it's on, such as "on Harbor Point: annual subscription" or "with Dana Ruiz", as a link.

## Record pages

- **Organization.**
  - The header shows the name, industry and website, with Edit and Delete.
  - Figures: open deals, open value, expected revenue and revenue won in the last 12 months.
  - Its notes.
  - Its contacts as a short table, with Add contact.
  - Its deals as a short table with stage and value, with Add deal.
  - Its combined timeline.
- **Contact.**
  - The header shows the name, job title, organization (a link) and status, with Edit and Delete.
  - Email (a mailto link) and phone.
  - The deals they're the main contact for, with Add deal.
  - Log activity, and the rolled-up timeline.
- **Deal.**
  - The header shows the name, organization (a link), stage and the Late label when late, with Edit and Delete.
  - Figures: value, probability, expected revenue and close date.
  - The main contact, as a link.
  - A row of the six stages showing how far it has come. This is for display only.
  - Log activity, and the timeline.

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

  Clicking a card opens the deal.
- **Dragging.** A card can be dragged to any place in any column. While it's dragged, a gap shows where it'll land, and it stays where it's dropped, after a refresh too. All the totals change the moment the card is dropped, before the server replies. If the save fails, the card goes back and a message says why. Cards can also be moved with the keyboard: Space to pick up, arrow keys to move and Space to drop.
- **Adding.** Each column header has an add button that opens Add deal at that stage. The new deal appears at the top of the column.
- **Scrolling.** The board fits the window's height, and each column scrolls on its own.

## Dashboard

Everything on the dashboard comes from the data and updates whenever the data changes, such as after a deal is marked won or a follow-up is added.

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
- **Follow-ups.** Grouped as Overdue, Today and Next 7 days, oldest first. Each shows its description, its record (a link), its date and a checkbox to mark it done. Done follow-ups leave the list. If there are none: "No follow-ups due in the next 7 days."
- **Recent activity.** The 10 newest timeline entries dated now or earlier, across every record, each with a link to its record.

## Sample data

The salesperson is an account executive at a small B2B software company, selling annual subscriptions and implementation work to mid-sized businesses. Every screen should look alive on first start.

- **Organizations.** About 60, across Manufacturing, Logistics, Healthcare, Financial services, Retail, Education, Professional services, Construction, Hospitality and Nonprofit. Each has a made-up name, a website on `.example`, an industry and short notes for some.
- **Contacts.** About 180, with 1 to 5 at each organization and 6 independent consultants with no organization. About 70 are leads, 45 qualified and 65 customers. Customers work at organizations with won deals. Each has an email on `.example`, a phone number and a job title.
- **Deals.** About 200, with names such as "Harbor Point: annual subscription", "Harbor Point: implementation" and "Fernwood Dental: seat expansion". Values run from $5,000 to $150,000 in steps of $500. Implementation work is mostly under $40,000.
  - About 85 won and 45 lost, with close dates spread over the last 12 months. Recent months are a little stronger, and a few are won this month.
  - About 70 open: New 20, Qualified 18, Proposal 17 and Negotiation 15. They're expected to close over the next four months, and 6 are late.
  - Most probabilities are the stage's usual one, and a few are set by hand.
  - Most deals have a main contact.
- **Stage history.** Each deal has stage changes that match its stage, spread over its life. A few skip a stage, and the lost ones are lost from different stages.
- **Activities.** About 1,200 over the last 12 months: calls, emails and notes. Their descriptions fit a software sale, such as discovery calls, demos, pricing, security reviews, contract changes and kickoffs.
  - About 8 follow-ups are overdue and 12 are due in the next 7 days, at least 2 of them today. About 15 are due later, and older ones are done.
  - The most recent activities are from today and the days just before.
- **Fixed.** Nothing in the past is dated after now. The data is the same every time it's made, apart from dates, which are relative to the day it's made.

## Running and keeping data

- **`npm run dev`** starts the backend and the frontend together and opens the dashboard in the browser. It works the same on Mac, Linux and Windows. Its first run installs what's missing.
- **Saved data.** The data lives in one SQLite file, `data/accountable.db`, which git ignores. Every change is saved when it's made and is still there after a refresh or a restart.
- **First start.** When the file doesn't exist, the backend creates it and fills it with the sample data.
- **`npm run seed`** replaces all the data with fresh sample data. It works while the app is running, and the next refresh shows the new data.
- **`npm test`** runs every test and fails if any test fails. The tests use their own database file and never touch yours.
- **No internet** is needed once the app is installed.

## Quality

- **Speed.** With the full volume (500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities) on a typical laptop:
  - Every page shows its data within 1 second of opening.
  - Search and sort respond within a tenth of a second.
  - A dropped card's totals change at once.
- **No errors in the console.** The browser's console shows no errors or warnings on any page.
- **The browser.** Google Chrome, current version. Other modern browsers should work but aren't tested.
- **The look.** Every screen follows the brand and Part 2's visual design.
- **Done.** Someone has used every section and every action in Chrome and checked each screen by eye, as success criterion 8 describes.

---

# Part 2: Design

## Architecture

```
Browser (React app)
   |  page requests, and /api/* passed through by Vite's proxy
Vite dev server  http://localhost:5173
   |  /api/*
FastAPI backend  http://127.0.0.1:8000
   |  SQLAlchemy Core
SQLite file  data/accountable.db
```

- **The frontend** is a single-page React app. It gets all its data from the backend's JSON API under `/api`. Vite's proxy passes `/api` to the backend, so there's one address to open and no cross-origin setup.
- **The backend** listens on 127.0.0.1 only, so nothing outside the computer can reach it.
- **The rules live in the backend:** probabilities, close dates, stage-change entries, places in columns, delete rules, lateness, follow-up windows and every dashboard figure. The frontend works out only what it must show instantly, which is the board's totals while a card moves. It works them out the same way.
- **Today.** The backend works out today from the computer's clock, unless `ACCOUNTABLE_TODAY` is set, which the tests use. `GET /api/meta` gives the frontend today's date and the stages with their usual probabilities, so the frontend has no second copy of them.

### Repo layout

```
package.json            npm scripts; frontend/ is an npm workspace
pyproject.toml, uv.lock
scripts/dev.mjs         first-run installs, then starts both servers
backend/accountable/    the FastAPI app: database, rules, API, sample data
backend/tests/          pytest
frontend/               the React app, with its Vitest tests beside the code
e2e/                    Playwright Test
data/                   the database file (git-ignored)
```

## Libraries

| Need | Library |
|---|---|
| Routing | React Router |
| Fetching, caching and instant updates | TanStack Query |
| Tables: sort, filter, search | TanStack Table |
| Drawing only the rows on screen | TanStack Virtual |
| Drag-and-drop board | dnd-kit (core and sortable) |
| Charts | Recharts |
| Dialogs, menus, popovers, tooltips, checkboxes | Radix UI primitives, styled to the brand |
| Searchable pickers | cmdk, inside a Radix popover |
| Forms and validation | React Hook Form with Zod |
| Dates | date-fns |
| Icons | Lucide |
| Short messages | Sonner |
| Fonts, bundled for offline use | Fontsource: Instrument Sans, Instrument Serif, JetBrains Mono |
| Styling | CSS Modules, with the brand in CSS custom properties |
| Running both servers | concurrently |
| API | FastAPI with Pydantic, served by Uvicorn |
| Database | SQLAlchemy Core with SQLite |
| Sample people's names and phone numbers | Faker, with a fixed seed |
| Tests | pytest with FastAPI's TestClient; Vitest with Testing Library; Playwright Test using installed Chrome |

Putting the colors in CSS custom properties means dark mode later is a second set of values, not a restyle.

## Data model

All tables have `id` (integer primary key), `created_at` and `updated_at`. Times are stored in UTC and shown in local time. Close dates and follow-up dates are plain dates.

**organizations**

| Column | Type | Notes |
|---|---|---|
| name | text, required | unique, ignoring case |
| website | text | |
| industry | text | |
| notes | text | |

**contacts**

| Column | Type | Notes |
|---|---|---|
| name | text, required | |
| email | text | |
| phone | text | |
| job_title | text | |
| organization_id | integer | refers to organizations; empty for no organization |
| status | text, required | `lead`, `qualified` or `customer` |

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

**stage_changes**

| Column | Type | Notes |
|---|---|---|
| deal_id | integer, required | refers to deals |
| from_stage | text, required | |
| to_stage | text, required | |
| changed_at | datetime, required | |

Indexes cover every foreign key, `deals (stage, position)`, `activities.occurred_at`, `activities.follow_up_date` and `stage_changes.changed_at`. Check constraints hold the allowed values and the one-of rule for activities.

## Backend rules

Each change happens in one transaction.

- **Moving a deal** (`POST /api/deals/{id}/move`, with the stage and the id of the card it was dropped before, or none for the bottom):
  1. Apply the stage-change rules in Part 1.
  2. Renumber the positions in the columns it left and joined.

  Using the next card's id, not a number, keeps this right when the Won and Lost columns hide older cards.
- **Updating a deal** with a new stage applies the same rules and puts the deal at the top of its new column. If the request also gives a probability for an open stage, that probability is used. For Won and Lost the probability is always 100 or 0.
- **The main contact** must belong to the deal's organization. A request that breaks this is refused with a clear message.
- **Deleting:**
  - An organization: refused with 409 and the deal count if it has deals. Otherwise its contacts are unlinked and it's deleted.
  - A contact: their deals are unlinked, their activities deleted, then the contact.
  - A deal: its activities and stage changes are deleted, then the deal.
- **Lists** include what tables and dialogs need, worked out in the query:
  - For organizations: contact count, deal count, open deal count and open value.
  - For contacts: organization name, deal count and activity count.
  - For deals: organization and contact names, expected revenue and whether it's late.
- **Timelines** merge activities and stage changes into one list, newest first. Each entry carries the record it's on.
- **Sample data:** `seed(size)` clears every table and fills them inside one transaction, so a running app never sees half the data. `size` is `sample` for `npm run seed` and first start, or `full` for the speed test.

## API

Everything is JSON under `/api`.

| Method and path | What it does |
|---|---|
| `GET /meta` | Today's date, and the stages with their labels and usual probabilities |
| `GET /organizations` | All organizations with their counts and open value |
| `POST /organizations` | Add one |
| `GET /organizations/{id}` | One, with its figures, contacts and deals |
| `PATCH /organizations/{id}` | Edit one |
| `DELETE /organizations/{id}` | Delete one, or 409 with the deal count |
| `GET /organizations/{id}/timeline` | Its combined timeline |
| `GET /contacts`, `POST /contacts` | All contacts; add one |
| `GET`, `PATCH`, `DELETE /contacts/{id}` | One contact, with their organization and deals |
| `GET /contacts/{id}/timeline` | Their rolled-up timeline |
| `GET /deals`, `POST /deals` | All deals; add one |
| `GET`, `PATCH`, `DELETE /deals/{id}` | One deal, with its organization and main contact |
| `POST /deals/{id}/move` | Move to a stage and place |
| `GET /deals/{id}/timeline` | Its timeline |
| `GET /pipeline` | The open deals and the deals closed in the last 30 days, in column order |
| `POST /activities` | Log an activity on a contact or a deal |
| `PATCH`, `DELETE /activities/{id}` | Edit an activity, including marking it done, or delete it |
| `GET /dashboard` | Every dashboard figure in one reply |

Errors:

- 422 for invalid input, with a message for each field.
- 404 for a record that doesn't exist.
- 409 for a duplicate organization name or a blocked delete.

Every error carries a plain-English message the frontend can show as it is.

## Frontend

| Address | Page |
|---|---|
| `/` | Dashboard |
| `/organizations`, `/organizations/:id` | Organizations table and page |
| `/contacts`, `/contacts/:id` | Contacts table and page |
| `/deals`, `/deals/:id` | Deals table and page |
| `/pipeline` | The board |

- **Data.** TanStack Query fetches everything. Each change refetches what it affects, such as the deal, its timelines, the tables, the board and the dashboard.
- **Instant updates.** Moving a card and marking a follow-up done change the screen at once and undo themselves if the save fails.
- **Shared components:**
  - DataTable, one for all three tables
  - RecordDialog, a form per record type
  - DeleteDialog
  - Timeline and LogActivity
  - StageChip and StatusChip
  - Money and DateText, which hold the formats
  - The four dashboard charts

## Visual design

### Color tokens

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F0F4F5` | Page background |
| `--panel` | `#FFFFFF` | Panels, cards, dialogs, tables |
| `--ink` | `#073B4C` Midnight | Text and icons |
| `--ink-muted` | `#456C79` | Secondary text, column headings (5.7:1 on white) |
| `--ink-faint` | `#6A8994` | Placeholders and disabled text only |
| `--line` | `#E3EAEC` | Table row dividers, input borders at rest |
| `--tint` | `#F5F8F9` | Row hover, column background on the board |
| `--primary` | `#06D6A0` Sea Green | Primary buttons (Midnight text), Won, the main chart series |
| `--secondary` | `#FFC145` Marigold | Qualified, the second chart series |
| `--tertiary` | `#F78C6B` Coral | Proposal, Lead |
| `--info` | `#118AB2` Cerulean | New, focus rings, links on hover |
| `--alert` | `#EF476F` Raspberry | Late, overdue, Delete buttons (white bold text) |
| `--mist` | `#CDD8DB` Sea Mist | Lost, neutral chips |

Text versions of the bright colors, for small text on white or `--bg`, are all at least 4.5:1 on both:

| Token | Value |
|---|---|
| `--primary-text` | `#037C5D` |
| `--secondary-text` | `#8A6825` |
| `--tertiary-text` | `#A15B46` |
| `--info-text` | `#0F7799` |
| `--alert-text` | `#C43A5B` |

### Stage and status colors

Stages (decision 1):

| Stage | Fill | Text on the fill |
|---|---|---|
| New | Cerulean | white, bold |
| Qualified | Marigold | Midnight |
| Proposal | Coral | Midnight |
| Negotiation | Midnight | white |
| Won | Sea Green | Midnight |
| Lost | Sea Mist | Midnight |

Contact statuses run from Coral to Sea Green as a contact warms up: Lead Coral, Qualified Marigold, Customer Sea Green, each with Midnight text.

Chips are pills with a fill, or a colored dot and text where a fill would be too heavy, such as column headers.

### Type

| Use | Font | Size and weight |
|---|---|---|
| Page title | Instrument Sans | 28px, 600 |
| Panel title | Instrument Sans | 16px, 600 |
| Body and table text | Instrument Sans | 14px, 400 |
| Column headings, labels | Instrument Sans | 12px, 600, muted ink |
| Dashboard summary line, empty states | Instrument Serif | 22px for the summary line; italic for empty states |
| Money, counts, percentages, dates in tables and cards | JetBrains Mono | 13 to 14px in tables; 28px, 500 in dashboard figures |

Numbers in tables are right-aligned with tabular figures so they line up.

### Shapes and spacing

- **Spacing** is on a 4px grid. The usual gaps are 8, 12, 16, 24 and 32px.
- **Corners:** panels 16px, cards and dialogs 12px, buttons and inputs 10px, chips fully rounded.
- **Panels** have no outline. They stand apart from the page by their white fill and a faint shadow.
- **Shadows.** A dragged card gets a deeper shadow.
- **Borders.** No panel has a border on one edge, and the top of the page has no rule under it. Late cards are marked by their label and date color, not a colored stripe.
- **Inputs** have a 1px `--line` border, with a 2px Cerulean focus ring that every focusable element shares.
- **Buttons:**
  - Primary: Sea Green with Midnight text.
  - Secondary: `--tint` with Midnight text.
  - Destructive: Raspberry with white bold text.
  - Icon buttons have no fill until hovered.
- **Table rows** are 44px tall, with `--line` dividers.

### Charts

- **Gridlines** are horizontal and light, with no chart border and no 3D.
- **Axes** have 12px muted labels and shortened money, such as `$40k`.
- **Tooltips** are white panels with the exact amount and count.
- **The revenue line** is Sea Green, 2.5px, with a flat light fill below at most. It uses no gradient.
- **The bar chart** shows won in Sea Green and lost in Sea Mist.
- **Funnel and pipeline bars** use the stage colors.
- **Every chart** has a title that says what it shows, such as "Revenue won, last 12 months".

### Motion

- Most changes take 150 to 200ms.
- Cards slide into place on drop, and the totals count to their new value.
- With the system's reduce-motion setting on, everything changes at once.

### Words

Plain business English, short labels, sentence case and no exclamation marks.

- **Buttons:** Add organization, Add contact, Add deal, Log activity, Save, Cancel, Delete, Edit, Mark done.
- **Messages:** "Deal added", "Changes saved", "Contact deleted".
- **Empty states:** "No activity yet. Log a call, email or note to start the timeline." and "No deals at this stage."
- **Errors** say what to do: "Enter a value in US dollars", "Pick an organization".

## Screens

- **Shell.** The sidebar holds the product name, a one-line tagline in Instrument Serif and the five sections. The page area holds the page title with its main action on the right, then the content on the `--bg` background.
- **Dashboard.** The summary line and the four figures across the top. Below them, the revenue line and the follow-ups side by side. Then the bar chart, the funnel and the open pipeline. Then recent activity. The arrangement is the designer's call, and the mockups try different ones.
- **Tables.** One white panel with the search box, the filter and the count above the rows, and the Add button in the page header.
- **Record pages.** The header with actions, then two columns: details, figures and linked records on the left, and Log activity with the timeline on the right.
- **Pipeline.** The board's totals in the page header, then six columns across the full width, each a `--tint` lane of white cards.

### For the mockups

Fixed in every mockup:

- the brand colors, fonts and surfaces
- the stage colors
- the content listed above for the dashboard and the board
- light mode only, at 1440 by 900

Free to vary between the three:

- whether the sidebar is white or Midnight with Sea Mist text
- the dashboard's arrangement and density
- the chart styles within the rules above
- the card design
- how much the accent serif is used

## Chosen design

**Dashboard: mockup A** (`docs/mockups/a-dashboard.png`). **Pipeline: mockup C** (`docs/mockups/c-pipeline.png`).

**Why:**

- **A's dashboard:** the four figures sit across the top as separate tiles, and the revenue chart is the largest thing on the page.
- **C's pipeline:** it looks less busy than the other two boards.

**From A, the shell and the dashboard:**

- A white sidebar with the product name in Instrument Sans and the tagline in the serif. The current section is filled with `--bg`, and its icon is in `--primary-text`.
- The serif is used only for the tagline and the summary line.
- The layout, top to bottom:
  - The page title with Add deal, then the summary line under it.
  - The four figures as separate white tiles.
  - The revenue line, 8 of 12 columns wide, beside the follow-ups, 4 of 12. Both panels are 420px tall, and the follow-ups list scrolls inside its panel.
  - The bar chart, the funnel and the open pipeline in a row of three.
  - Recent activity across the full width, in two columns of five.
- **Revenue line:** a light flat fill. The highest month is labelled with its amount. The current month is dashed and labelled "so far", because it's incomplete, and the panel says so.
- **Funnel:** left-aligned bars in the stage colors. Above each bar are the stage, its count and its value, and each bar's share of the first sits at its end.
- **Open pipeline:** a 28px bar split by stage, with each stage's share printed inside. Under it, a table of stage, deals, value and expected revenue, with an All open total. An Open the board link goes to the board.

**From C, the board:**

- The page header gives the totals as a sentence in the serif: "70 open deals worth $2,728,000, with $1,040,300 expected."
- Six `--tint` lanes sit straight on the page background, with no surrounding panel.
- **Column headers:** a stage dot, the stage name in the serif at 22px, the count and an add button. Under them are the column's total value and its expected revenue. Won and Lost show "Last 30 days" instead of expected revenue.
- **Cards,** top to bottom:
  - the organization, small and muted
  - the deal name
  - the value at 17px in JetBrains Mono
  - the probability as a thin bar in the stage color, with the percentage beside it
  - the close date, with the Late label when late, and the main contact's initials

**Where they meet:** the app has one shell, so the board uses A's white sidebar. C's sidebar on the page background isn't used.

## Security

- **The backend listens on 127.0.0.1 only.** There's no sign-in in the MVP because nothing beyond this computer can reach it.
- **Every input is checked** by Pydantic, and every database statement is built by SQLAlchemy Core, never from strings.
- **Shown text is escaped** by React, and no stored text is ever rendered as HTML.
- **Website links** are only `http` or `https`, and they open with `rel="noopener noreferrer"`.
- **No secrets.** The MVP has no secrets or keys.

## Testing

`docs/plan.md` lists the tests. The approach:

- **Backend unit tests (pytest)** cover every rule in Part 1:
  - probabilities, close dates and stage-change entries
  - places in columns
  - each delete rule
  - lateness and the follow-up windows
  - the timelines' roll-ups
  - every dashboard figure against hand-worked data
  - the sample data's promises, such as the counts, the dates and a late deal existing
- **Frontend unit tests (Vitest)** cover the money and date formats, the board's totals, table search and sort, and the forms' checks.
- **End-to-end tests (Playwright Test, installed Chrome)** walk through each success criterion in `docs/intent.md`.
  - They start the app on their own ports with their own database and a fixed `ACCOUNTABLE_TODAY`. Playwright's clock fixes the browser's time to the same moment.
  - They fail on any console error.
  - One test loads the full-volume data and checks the speed targets.
