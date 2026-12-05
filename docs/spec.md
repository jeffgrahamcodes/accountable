# Spec: Accountable

This file sums up Accountable as it is today: the problem it solves, what it is, the terms it uses, and where the detail lives. The detail is in `docs/specs/`, one file per product area, and each area file says what its area does (Part 1: Requirements) and how it's built and how it looks (Part 2: Design). Together they're the source of truth for the product. A change updates the files it affects on its own branch, so that once the change is merged, the spec describes the product with that change in it.

Each change's intent and plan are kept in `docs/changes/<branch name>/` as a record of that change. The stack is in `docs/TECH_STACK.md`, and the look follows the brand skill in `.claude/skills/brand/`.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for a small sales team, shared on the web: a private Salesforce that does the everyday CRM essentials really well. It's sharp, modern and professional, and a pleasure to use.

**Who uses it:** a small sales team at a B2B software company: account executives who use Accountable every day. Each signs in with their own email and password, and they all work on the same organizations, contacts and deals. Supabase holds the data and the sign-ins, and Render runs the app. No other systems are involved yet.

**Five sections:**

| Section | What it's for |
|---|---|
| Dashboard | The landing page: how sales are going at a glance, and the follow-ups that need doing |
| Organizations | The companies we do business with, each with its contacts, its deals and a combined timeline |
| Contacts | The people we deal with, including leads and customers, filtered by status, each with a timeline |
| Deals | The potential sales, each with its stage, value, close date and timeline, with late deals standing out |
| Pipeline | The deals as cards on a board, one column per stage, moved by dragging |

**On every page,** a top bar holds a search box that finds any organization, contact or deal by name, and your initials, which open a menu with the theme (Light, Dark or System) and Sign out.

**Four kinds of record:**

- **Organization:** a company we do business with. Name, website, industry and notes. It has many contacts and many deals.
- **Contact:** a person we deal with. Name, email, phone, job title, an optional organization (none for someone such as an independent consultant), and a status: lead, qualified or customer. A lead is a contact with the lead status, so there's no separate list of leads. Status is changed by hand; winning a deal doesn't change it.
- **Deal:** a potential sale. Name, its organization (required), an optional main contact, its stage (New, Qualified, Proposal, Negotiation, Won or Lost), its value in US dollars, its probability of close, and its expected or actual close date.
- **Activity:** a note, call or email that happened, or needs to happen, with a contact or a deal. A description, when it happened, and optionally a follow-up date and whether it's done.

Each organization, contact, deal and activity records who added it and who last changed it, and each stage change records who moved the deal.

**What always holds:**

- The team uses it on the web, at its onrender.com address. Nothing of it shows until you sign in.
- For development it runs with one documented command that works on Mac, Linux and Windows. That needs an internet connection, for Supabase. A second command runs it on a local file with a stand-in sign-in, and the tests run that way too, so they need no internet connection and never touch the team's data.
- Every change is kept: it's still there after a browser refresh and after a restart, and the rest of the team sees it on their next refresh.
- One documented command resets a local copy to the sample data, to start again from scratch. Nothing resets the team's data.
- It stays quick with a small team's data: up to about 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities. Tables show every record without paging.
- It follows Accountable's brand, which takes priority over general design guidance. It has a light and a dark mode, and by default follows the device's setting. It's designed for a laptop or desktop screen.

**Not in Accountable yet:**

- Roles and permissions: everyone who can sign in can do everything
- Signing up in the app, signing in with Google or a magic link, or resetting a password
- Views of one person's own records or follow-ups: everything shows the whole team's
- Moving data between a local file and Supabase
- A layout for phones
- AI features
- Email, calendar or phone integrations
- Currencies other than US dollars
- Reports beyond the dashboard
- Tags or custom fields
- Changing the pipeline stages
- Importing or exporting data

## Terms

- **Open deal:** a deal at New, Qualified, Proposal or Negotiation. **Closed deal:** a deal at Won or Lost.
- **Expected revenue:** a deal's value times its probability. For a group of deals it's the sum over the open ones.
- **Late deal:** an open deal whose close date is before today.
- **Follow-up:** an activity with a follow-up date that isn't marked done. It's **overdue** when the date is before today and **due** when the date is today or in the 7 days after.
- **Timeline entry:** an activity or a stage change.
- **The last 12 months:** this month and the 11 before it.
- **The last 30 days:** today and the 29 days before it.
- **Today:** the date in the team's time zone (decision 10).
- **Person:** someone who can sign in. People are added in Supabase's dashboard and given access there (decision 13). A person's **name** is their display name there, or their email when they have none.

## Area files

The detail is in `docs/specs/`, one file per product area.

| File | What it covers |
|---|---|
| `docs/specs/shell.md` | The app shell: the sidebar, the top bar and the menu under your initials, addresses, Page not found, screen widths and the server-down message |
| `docs/specs/auth.md` | Sign-in and people: signing in and out, staying signed in, checking tokens, who gets in (decision 13), names and initials, who did what (decision 9), and the stand-in sign-in (decision 11) |
| `docs/specs/search.md` | The top bar's search, which finds any organization, contact or deal by name |
| `docs/specs/theme.md` | Light and dark mode: Light, Dark or System in the menu (decision 12), how the choice is kept and how the page follows it |
| `docs/specs/records.md` | What organizations, contacts and deals share: their tables, adding and editing (activities too), deleting, the lists' figures, and the layout of tables and record pages |
| `docs/specs/organizations.md` | Organizations: their rules, their page, their table in the data model and their API |
| `docs/specs/contacts.md` | Contacts: their rules, their page, their table in the data model and their API |
| `docs/specs/deals.md` | Deals: decisions 3, 4 and 7, stage changes, the deal page, the `deals` and `stage_changes` tables and their API |
| `docs/specs/activities.md` | Activities and timelines: logging, follow-ups, what each timeline includes and its order, the `activities` table and their API |
| `docs/specs/pipeline.md` | The board: columns, cards, dragging and keyboard moves, positions, moving a deal and its design reference |
| `docs/specs/dashboard.md` | The dashboard: figures, charts, the funnel (decision 2), follow-ups, recent activity and its design reference |
| `docs/specs/sample-data.md` | The sample data, the full-volume set (decision 5) and the seed |
| `docs/specs/running.md` | Running and keeping data: `npm run dev` (decision 6) and `npm run dev:local`, the settings in `.env`, saved data, migrations and first start, the commands, hooks and CI, and ports |
| `docs/specs/deploy.md` | Deploying to Render: `render.yaml`, serving the built frontend, and `npm run build` and `npm start` |
| `docs/specs/architecture.md` | How it's built: the parts, the team's today (decision 10), repo layout, libraries, the conventions both ends follow, and the shared parts of the data model, backend rules, API and frontend |
| `docs/specs/design.md` | Visual design: color tokens, stage and status colors (decision 1), dark mode's surfaces (decision 8), contrast, type, shapes, charts, motion, words, formats and the mockups |
| `docs/specs/security.md` | Security: signing in on every request, what the backend answers, Supabase's Data API kept out, checked input and shown text, links and the one secret |
| `docs/specs/testing.md` | Quality targets, what each test file proves, and the checks by eye |

## Decisions

These settle questions the product raised. The code and tests refer to them by number. Each one is kept in its area's file, with that area's smaller rules and the points worth knowing about it.

| Decision | Area file |
|---|---|
| 1. Stage colors | `docs/specs/design.md` |
| 2. What the funnel measures | `docs/specs/dashboard.md` |
| 3. A deal's main contact | `docs/specs/deals.md` |
| 4. Correcting a closed deal | `docs/specs/deals.md` |
| 5. How much sample data | `docs/specs/sample-data.md` |
| 6. The one command | `docs/specs/running.md` |
| 7. The Deals table's filter | `docs/specs/deals.md` |
| 8. Dark mode's surfaces | `docs/specs/design.md` |
| 9. What counts as a change | `docs/specs/auth.md` |
| 10. The team's today | `docs/specs/architecture.md` |
| 11. Signing in without Supabase | `docs/specs/auth.md` |
| 12. System by default | `docs/specs/theme.md` |
| 13. Who gets in | `docs/specs/auth.md` |
