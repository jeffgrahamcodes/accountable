# Spec: Accountable

This file describes Accountable as it is today: the problem it solves, what it does (Part 1), and how it's built and how it looks (Part 2). It's the source of truth for the product. A change updates this file on its own branch, so that once the change is merged, this file describes the product with that change in it.

Each change's intent and plan are kept in `docs/changes/<branch name>/` as a record of that change. The stack is in `docs/TECH_STACK.md`, and the look follows the brand skill in `.claude/skills/brand/`.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials really well. It's sharp, modern and professional, and a pleasure to use.

**Who uses it:** one salesperson, an account executive at a small B2B software company, using Accountable on their own computer every day. The rest of the sales team joins later. No other systems are involved yet.

**Five sections:**

| Section | What it's for |
|---|---|
| Dashboard | The landing page: how sales are going at a glance, and the follow-ups that need doing |
| Organizations | The companies we do business with, each with its contacts, its deals and a combined timeline |
| Contacts | The people we deal with, including leads and customers, filtered by status, each with a timeline |
| Deals | The potential sales, each with its stage, value, close date and timeline, with late deals standing out |
| Pipeline | The deals as cards on a board, one column per stage, moved by dragging |

**Four kinds of record:**

- **Organization:** a company we do business with. Name, website, industry and notes. It has many contacts and many deals.
- **Contact:** a person we deal with. Name, email, phone, job title, an optional organization (none for someone such as an independent consultant), and a status: lead, qualified or customer. A lead is a contact with the lead status, so there's no separate list of leads. Status is changed by hand; winning a deal doesn't change it.
- **Deal:** a potential sale. Name, its organization (required), an optional main contact, its stage (New, Qualified, Proposal, Negotiation, Won or Lost), its value in US dollars, its probability of close, and its expected or actual close date.
- **Activity:** a note, call or email that happened, or needs to happen, with a contact or a deal. A description, when it happened, and optionally a follow-up date and whether it's done.

**What always holds:**

- It runs locally with one documented command that works on Mac, Linux and Windows, and needs no internet connection once installed.
- Every change is kept: it's still there after a browser refresh and after a restart.
- One documented command resets the data to the sample data, to start again from scratch.
- It stays quick with one busy salesperson's data: up to about 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities. Tables show every record without paging.
- It follows Accountable's brand, which takes priority over general design guidance. It has a light mode, the default, and a dark mode, and it's designed for a laptop or desktop screen.

**Not in Accountable yet:**

- Sign-in, user accounts, several people sharing the same data, or a record of who did what
- Reaching Accountable from anywhere but the computer it runs on
- A layout for phones
- Following the device's own dark mode setting
- AI features
- Email, calendar or phone integrations
- Currencies other than US dollars
- Reports beyond the dashboard
- Tags or custom fields
- Changing the pipeline stages
- Importing or exporting data

## Decisions

These settle questions the product raised. The code and tests refer to them by number.

1. **Stage colors.** The brand gives its colors in order (Sea Green, Marigold, Coral, then Cerulean, then Raspberry) and names pipeline stages as an example. There are six stages, though, and taking the order literally makes New green and Won Raspberry, the alert color. So meaning comes first, using only brand colors: New Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green, Lost grey (Sea Mist). Raspberry is kept for alerts only: late deals and overdue follow-ups. In dark mode, Midnight would almost disappear on the dark page, and Sea Mist would be the brightest color on screen, so lost deals would stand out more than won ones. So in dark mode only, Negotiation is a lighter blue from the Midnight family and Lost is a dim grey (see Stage and status colors). The other four stages keep their colors in both modes.
2. **What the funnel measures.** "How much value reaches each stage" could mean (a) the value of the open deals sitting at each stage now, or (b) the value of the deals that got at least as far as each stage. The funnel is (b), because only (b) narrows like a funnel and ends at Won, and the stage-change entries make it possible. It covers the open deals and the deals closed in the last 12 months. A deal that skipped a stage counts as having passed it, and a lost deal counts up to the stage it was lost from. The value at each open stage, reading (a), appears on the dashboard separately as the open pipeline.
3. **A deal's main contact.** The main contact must be one of the deal organization's contacts, so an organization's timeline and its contacts' timelines tell the same story. Changing a deal's organization clears a main contact who doesn't belong to the new one. If a contact later moves to another organization, their deals keep them as main contact, and re-picking the deal's own organization in its form keeps them too.
4. **Correcting a closed deal.** Moving a deal to Won or Lost sets its close date to that day. The close date can still be changed afterwards in the deal's form, for a deal won last week and only recorded today. A close date picked in the form along with the new stage is used as it is, even when it's the saved one. Probability is fixed at 100% for Won and 0% for Lost and can't be set by hand. A closed deal can be moved back to an open stage. It takes that stage's probability and keeps its close date, so it shows as late until the date is changed.
5. **How much sample data.** The speed target's volume (500 organizations, 2,000 contacts, 1,000 deals, 10,000 activities) is more than one salesperson's year. The sample data is one realistic book of business, about 60 organizations, 180 contacts, 200 deals and 1,200 activities. A separate full-volume data set, made the same way, is used only by a test that proves the app stays quick.
6. **The one command.** Someone non-technical has to install Node.js and uv once before anything runs. `docs/STATUS.md` lists those installs and then one command, `npm run dev`. On its first run it installs the npm and Python packages it needs, then starts the app and opens the dashboard in the default browser. Later runs skip the installs.
7. **The Deals table's filter.** The Deals table holds a year of closed deals beside the open ones, so it has a filter like the contacts' status filter: Open, Won, Lost and All, each with its count. It opens on Open, sorted by close date, soonest first, so late deals sit at the top. A search that finds nothing in the chosen filter, while some deal outside it matches, offers to search all deals.
8. **Dark mode's surfaces.** The brand gives dark mode a `#04232E` page with black panels and cards. That makes panels darker than the page, which is the reverse of most dark designs, but it's taken literally: panels, cards, tiles, the sidebar and dialogs are pure black. Shadows don't show on black, so two things replace them in dark mode. Dialogs sit over a backdrop in the page color, which hides the black panels behind them. Floating surfaces that can open over a black panel (pickers, menus, chart tooltips and messages) get a 1px `--line` edge. The brand's "no outline" rule is about panels, and these aren't panels. Light mode keeps its shadows and has no edges.

### Smaller rules

- **Today** is the computer's local date and time zone. Overdue follow-ups, late deals, this month, the last 30 days, the last 12 months and the close date on Won or Lost all use it.
- **The sample data ages.** It's dated relative to the day it's made, so a follow-up due tomorrow is overdue next week. `npm run seed` brings it back to the present. The tests fix today to a known date.
- **An activity belongs to exactly one contact or one deal,** the one it was logged from, and stays there. The rolled-up timelines show it on the related records.
- **Rolled-up timelines follow today's links.** A contact's timeline shows the whole history of each deal they're the main contact for now. An organization's timeline shows the activities on its contacts and the activities and stage changes on its deals, each entry once.
- **Organization pages don't log activities.** Activities are logged on a contact or a deal. An organization page offers Add contact and Add deal, with the organization already filled in.
- **Stage-change entries** can't be edited or deleted. They go when their deal goes.
- **Creating a record adds no timeline entry.** A new deal's first entry is its first stage change.
- **New deals go to the top of their column.** So does a deal whose stage is changed in its form. A dragged card goes where it's dropped.
- **Changing the stage in the deal's form** fills in the new stage's probability, and for Won or Lost today's date, as soon as the stage is picked. You see both before saving, and can change the close date, and for an open stage the probability, before saving.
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
- **Two browser tabs:** the last save wins, and the other tab shows it on its next refresh. The same goes for switching between light and dark mode.
- **The mode is kept by the browser,** not with the data. It's remembered after a refresh and a restart, and `npm run seed` doesn't change it. Another browser on the same computer starts in light mode.

### Worth knowing

- **Contrast.** On white, Sea Green (1.9:1), Marigold (1.6:1) and Coral (2.4:1) are too light for text, so text in those colors uses the darker shades under Visual design. White text on Cerulean (4.0:1) and Raspberry (3.6:1), as the brand pairs them, is below the usual 4.5:1 for small text, so those pairings are used only for bold labels and buttons. Accessibility isn't a formal target, but this keeps text readable all the same.
- **Contrast in dark mode.** The same rules hold. On the dark page, Cerulean (4.1:1) is too dark for small text, and the brand says to lighten Sea Green and Marigold for text on dark backgrounds. So dark mode has its own lighter text versions of all five bright colors. Each one is at least 4.5:1 on black, on the page and on `--tint`, and so are `--ink` and `--ink-muted`. Text on the bright fills is the same in both modes: Midnight on Sea Green, Marigold and Coral, and white on Cerulean and Raspberry.
- **Speed.** At full volume a table holds up to 2,000 rows and the board a few hundred open cards. Tables draw only the rows on screen. The board is the part most likely to feel slow, so the full-volume test drags a card there.
- **Testing drag-and-drop.** The drag-and-drop library listens for real pointer movement, so the end-to-end tests drag with mouse steps rather than a single jump. This is the riskiest part of the test suite.
- **No raw SQL.** SQLite doesn't enforce foreign keys unless a raw setting is sent on each connection, so the backend applies every delete rule itself, in one transaction, with SQLAlchemy Core. The foreign keys are still declared, ready for Supabase's Postgres later.
- **No migrations.** The seed rebuilds the tables, so `npm run seed` also fixes a database file made before a schema change. Migrations come with Supabase's Postgres later.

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
- An address that isn't a page shows "Page not found", with a link to the dashboard.
- It's designed for screens 1280 pixels wide and up. Down to 1024 pixels everything still works, and the board scrolls sideways.
- When the backend can't be reached, a message says so: "Can't reach the Accountable server. Check it's still running, then refresh."
- **Light and dark mode.** A button at the bottom of the sidebar switches between the two modes, so it's on every page. It names the mode it switches to: "Dark mode" with a moon icon in light mode, and "Light mode" with a sun icon in dark mode.
  - Light mode is the default.
  - The choice is remembered after a refresh and a restart. Every page opens in it straight away, with no flash of the other mode.
  - Every part of the app follows the mode: every section and record page, the charts, dialogs, pickers, tooltips, messages and the server-down message, and the browser's own scrollbars and date pickers.
  - Switching changes every color at once, with no fade.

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

## Stage changes

A deal's stage changes when its card is dragged to another column, or when its stage is changed in its form. Either way:

1. Its probability becomes the new stage's usual probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% or Lost 0%. A probability set by hand stays until the stage changes. In the form you can override the new stage's probability before saving, for an open stage only.
2. Moving to Won or Lost sets the close date to today, unless the form gives another (decision 4).
3. An entry such as "Moved from Proposal to Negotiation" is added to the deal's timeline, dated now. It also shows in the dashboard's recent activity.
4. The deal takes its place in the new column: where it was dropped, or at the top when it was changed in the form.

Dragging a card within its own column only changes its place. It adds no entry.

## Activities and timelines

- **Logging.** Contact and deal pages have a Log activity box above the timeline. It has a type (Note, Call or Email), a description, a date and time that defaults to now, and an optional follow-up date. Until the date and time is changed by hand, it keeps up with the clock, and the activity is saved at the moment Log activity is pressed, to the second, so it sorts above a stage change made just before.
- **Editing and deleting.** Each activity in a timeline has Edit and Delete. Editing can change everything except the record it belongs to.
- **Done.** A follow-up has a checkbox to mark it done, both in timelines and on the dashboard. Unchecking it in a timeline makes it a follow-up again. Either way the screen changes at once, and goes back if the save fails.
- **Order.** Timelines show entries newest first by their date and time, and show every entry, with no paging.
- **What an entry shows.**
  - An activity shows its type icon, description and time. If it has a follow-up, it shows the follow-up date, marked overdue, due or done.
  - A stage change shows "Moved from X to Y" with the two stage colors, and its time.
- **What each timeline includes.**
  - A deal's timeline has its own activities and stage changes.
  - A contact's timeline has their own activities, plus the activities and stage changes of the deals they're the main contact for.
  - An organization's timeline has its contacts' activities, plus its deals' activities and stage changes.
  - In a rolled-up timeline, each entry says which record it's on, such as "on Harbor Point: annual subscription" or "with Dana Ruiz", as a link.
- **Empty.** A timeline with no entries says: "No activity yet. Log a call, email or note to start the timeline."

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

  Clicking a card opens the deal, and so does Enter on a focused card.
- **Dragging.** A card can be dragged to any place in any column. A drag starts only after 5 pixels of movement, so a click still opens the deal. While a card is dragged, a gap shows where it'll land, and it stays where it's dropped, after a refresh too. All the totals change the moment the card is dropped, before the server replies.
- **Keyboard.** Space picks a card up, the arrow keys move it, Space drops it and Escape cancels.
- **Quick moves.** Moves made in quick succession are saved one at a time, in order, and each card lands where it was dropped. If a save fails, that card goes back, the other moves stay, and a message says why.
- **Adding.** Each column header has an add button that opens Add deal at that stage. The new deal appears at the top of the column.
- **Scrolling.** The board fits the window's height, and each column scrolls on its own.
- **Empty column:** "No deals at this stage."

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
- **Follow-ups.** Grouped as Overdue, Today and Next 7 days, oldest first. Each shows its description, its record (a link), its date and a checkbox to mark it done. A follow-up marked done leaves the list at once, and comes back if the save fails. If there are none: "No follow-ups due in the next 7 days."
- **Recent activity.** The 10 newest timeline entries dated now or earlier, across every record, each with a link to its record.

## Sample data

The salesperson is an account executive at a small B2B software company, selling annual subscriptions and implementation work to mid-sized businesses. Every screen looks alive on first start.

- **Organizations.** 60, across Manufacturing, Logistics, Healthcare, Financial services, Retail, Education, Professional services, Construction, Hospitality and Nonprofit. Each has a made-up name, a website on `.example`, an industry and short notes for some.
- **Contacts.** 180, with 1 to 5 at each organization and 6 independent consultants with no organization. 70 are leads, 45 qualified and 65 customers. Customers work at organizations with won deals. Each has an email on `.example`, a phone number and a job title.
- **Deals.** 200, with names such as "Harbor Point: annual subscription", "Harbor Point: implementation" and "Fernwood Dental: seat expansion". Values run from $5,000 to $150,000 in steps of $500. Implementation work is mostly under $40,000.
  - 85 won and 45 lost, with close dates spread over the last 12 months. Recent months are a little stronger, and a few are won this month, between the 1st and today.
  - 70 open: New 20, Qualified 18, Proposal 17 and Negotiation 15. They're expected to close over the next four months, and 6 are late.
  - Most probabilities are the stage's usual one, and a few are set by hand.
  - Most deals have a main contact.
- **Stage history.** Each deal has stage changes that match its stage, spread over its life. A few skip a stage, and the lost ones are lost from different stages.
- **Board order.** The Won and Lost columns are ordered newest close date first, and the open columns by close date.
- **Activities.** About 1,200 over the last 12 months: calls, emails and notes. Their descriptions fit a software sale, such as discovery calls, demos, pricing, security reviews, contract changes and kickoffs.
  - 8 follow-ups are overdue and 12 are due in the next 7 days, at least 2 of them today. About 15 are due later, and older ones are done.
  - The most recent activities are from today and the days just before.
- **Fixed.** Nothing in the past is dated after now. The data is the same every time it's made, apart from dates, which are relative to the day it's made. Organization names come from fixed lists, not from Faker, so tests can rely on them.
- **Full volume.** A `full` size, used only by the speed test, makes 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities the same way.

## Running and keeping data

- **`npm run dev`** starts the backend and the frontend together and opens the dashboard in the browser. It works the same on Mac, Linux and Windows. Its first run installs what's missing, and needs the internet for that. If a port it needs (8000 or 5173) is taken, it stops and says which.
- **Saved data.** The data lives in one SQLite file, `data/accountable.db`, which git ignores. Every change is saved when it's made and is still there after a refresh or a restart.
- **First start.** When the file doesn't exist, the backend creates it and fills it with the sample data before it answers any request.
- **`npm run seed`** replaces all the data with fresh sample data, without asking. It works while the app is running, and the next refresh shows the new data.
- **`npm test`** runs every test and fails if any test fails, or if unit test coverage is under 80%. The tests use their own ports and database file and never touch yours, so they work while `npm run dev` is running.
- **`npm run check`** runs the code checks (Prettier, ESLint, tsc, ruff, ty, a complexity limit of 15 per function and gitleaks), then `npm test`, and fails if any fails. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting.
- **Committing** runs a pre-commit hook, installed with the packages, that formats the staged files and stages the result, then runs ESLint, ruff check, tsc, ty and gitleaks. It leaves the tests to `npm run check`, so it takes a second or two.
- **Claude Code** runs `npm run check:quick` when it finishes a turn and gets one chance to fix a failure. It can't edit `.env`.
- **CI** runs on every push to any branch. It scans for secrets with gitleaks before installing anything, then runs `npm run check` with the Google Chrome on GitHub's runner. When it fails, the Playwright HTML report, with the failed tests' traces, is attached to the run. It needs no secrets.
- **No internet** is needed once the app is installed.

## Quality

- **Speed.** With the full volume (500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities) on a typical laptop:
  - Every page shows its data within 1 second of opening.
  - Search and sort respond within a tenth of a second.
  - A dropped card's totals change at once.
- **No errors in the console.** The browser's console shows no errors or warnings on any page, in either mode, in normal use.
- **The browser.** Google Chrome, current version. Other modern browsers should work but aren't tested.
- **The look.** Every screen follows the brand, Part 2's visual design and the design reference.
- **Checked by a person.** Passing tests is necessary but not enough. A screen isn't done until someone has used it in Chrome the way a salesperson would, checked it by eye and seen a clean console.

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

- **The frontend** is a single-page React app. It gets all its data from the backend's JSON API under `/api`. Vite's proxy passes `/api` to the backend, so there's one address to open and no cross-origin setup. People always run it on Vite's dev server, and the tests use the dev server too.
- **The backend** listens on 127.0.0.1 only, and answers only requests addressed to this computer (see Security).
- **The rules live in the backend:** probabilities, close dates, stage-change entries, places in columns, delete rules, lateness, follow-up windows and every dashboard figure. The frontend works out only what it must show instantly, which is the board's totals while a card moves. It works them out the same way.
- **Today.** The backend works out today from the computer's clock, unless `ACCOUNTABLE_TODAY` is set, which the tests use. `GET /api/meta` gives the frontend today's date and the stages with their usual probabilities, so the frontend has no second copy of them.

### Repo layout

```
package.json            npm scripts; frontend/ is an npm workspace
pyproject.toml, uv.lock
scripts/dev.mjs         first-run installs, then starts both servers
scripts/wait-for-api.mjs  waits for the backend, so the browser opens on a working app
scripts/steps.mjs       runs commands in turn and prints a PASS or FAIL summary
scripts/test.mjs        npm test: the three test suites
scripts/check.mjs       npm run check: the code checks, then the test suites
eslint.config.js, .prettierrc.json, .gitleaks.toml  the frontend lint and format rules, and the secrets scan
lefthook.yml            the git pre-commit hook
.claude/agents/         Claude Code's subagents: reviewer and ui-check
.claude/hooks/          Claude Code's hooks: check:quick when a turn ends, the .env guard, and the subagents' guards
.github/workflows/ci.yml  CI: gitleaks, then npm run check, on every push
backend/accountable/    the FastAPI app: database, rules, API, sample data
backend/tests/          pytest
frontend/               the React app, with its Vitest tests beside the code
frontend/src/styles/tokens.css  every color in the app, with a light and a dark value
e2e/                    Playwright Test
data/                   the database file (git-ignored)
docs/spec.md            this file: the product as it is today
docs/changes/<branch>/  each change's intent.md and plan.md
docs/mockups/           the mockups, the reference for the look
```

## Libraries

| Need | Library |
|---|---|
| Routing | React Router 7 |
| Fetching, caching and instant updates | TanStack Query |
| Tables: sort, filter, search | TanStack Table 8 |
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
| Styling | CSS Modules, with the brand in CSS custom properties, in a light and a dark set |
| Running both servers | concurrently |
| API | FastAPI with Pydantic, served by Uvicorn |
| Database | SQLAlchemy Core with SQLite |
| Sample people's names and phone numbers | Faker, with a fixed seed |
| Tests | pytest with FastAPI's TestClient (on `httpx2`); Vitest with Testing Library; Playwright Test using installed Chrome |

- **Pinned versions.** React Router stays on 7 and TanStack Table on 8. Their newer majors are on npm, and Table 9 rewrote its API.
- **`httpx2`, not `httpx`,** because the current Starlette warns that `httpx` is deprecated for the TestClient.

The colors are CSS custom properties, so dark mode is a second set of values, not a restyle. Dark mode needs no new library.

## Conventions

Both ends follow these.

- **Ports.** Development uses backend `127.0.0.1:8000` and Vite `5173`. The end-to-end tests use `8100` and `5180`. Every port is strict: if it's taken, the server stops with a message saying which port, rather than moving to another.
- **Environment settings:**
  - `ACCOUNTABLE_DB` is the database file. It defaults to `data/accountable.db`. A relative path is taken from the repo root, whatever folder the process starts in, and the folder is created if it's missing.
  - `ACCOUNTABLE_TODAY` is a local date and time, such as `2026-12-03T15:00:00`. It freezes the backend's clock at that moment.
  - `ACCOUNTABLE_API_PORT` tells Vite's proxy where the backend is. It defaults to 8000.
  - These are never set inline in an npm script, as in `X=1 command`, because Windows' `cmd` can't run that. The Node scripts and the Playwright config pass them instead.
- **Two kinds of time.**
  - Business times come from the app's clock, which may be frozen: today, activity times, stage-change times and close dates.
  - `created_at` and `updated_at` always come from the real clock. They're never shown, and they record the order things were saved in.
- **The API's JSON.**
  - Field names are snake_case, and the frontend types use them as they are.
  - Dates are `YYYY-MM-DD`. Times are ISO 8601 in UTC with a `Z`. The frontend shows them in local time.
  - Every error is `{"message": "...", "fields": {"name": "Enter a name"}}`, with `fields` only on 422.
- **Expected revenue.**
  - A deal's expected revenue is `(value × probability + 50) ÷ 100`, using integer division, in whole dollars. Halves round up.
  - A group's expected revenue is the sum of its open deals' expected revenue, so a column's total always equals the sum of its cards.
  - Python and TypeScript both use integer arithmetic for this. Python's `round()` rounds halves to even, so it's never used.
- **Funnel stage reached** (decision 2):
  - An open deal reached its current stage. A won deal reached Won.
  - A lost deal reached the stage it was lost from: the `from_stage` of its latest move to Lost. A deal created straight into Lost has no stage change, so it counts as reaching New.
  - A deal counts at every stage up to the one it reached, so a skipped stage counts as passed.
  - Only open deals and deals closed in the last 12 months are counted.
- **Positions.** Moving a card renumbers the columns it left and joined, from 0 at the top, with no gaps. New deals, and deals whose stage is changed in the form, go to position 0.
- **Timeline order.** Entries are newest first by their time. Ties go to the entry saved later (by `created_at`, then id). So a deal moved and then an activity logged at the same instant show the activity on top.
- **No failed requests in normal use.** Chrome logs every 4xx or 5xx reply as a console error, and the app must have a clean console. The frontend therefore checks everything it can before sending:
  - required fields and ranges
  - a duplicate organization name, against the organizations it has already loaded
  - the main contact, which the picker limits to the organization's contacts
  - an organization that still has deals, whose delete is never sent

  The backend still enforces every rule, for safety and for races between two tabs.
- **Refetching after a change.** Every successful change marks every query stale, so whatever is on screen refetches. The exceptions are a deleted record's own queries, which would only fail now, and the instant updates below.
- **Instant updates.** Moving a card and marking a follow-up done or not done update the screen at once, and put it back if the save fails. They follow TanStack Query's pattern for this:
  - Changes of the same kind share a mutation `scope`, so they're sent one at a time, in order.
  - Starting one cancels any fetch of the same data that's in flight.
  - Each remembers only its own change, so a failure undoes that change alone and leaves the ones after it on screen.
  - The data is refetched only when no change of that kind is still waiting. A refetch from one drag can then never overwrite the next drag.
- **Delete dialogs** fetch the record when they open, to get the real counts of linked records. The lists stay lean.
- **Animations** time themselves with `requestAnimationFrame`'s timestamps, never `Date.now()`, which is frozen in the end-to-end tests.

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
- **Updating a deal** with a new stage applies the same rules and puts the deal at the top of its new column. If the request also gives a probability for an open stage, that probability is used. For Won and Lost the probability is always 100 or 0. A close date sent with the new stage is used as it is; without one, Won and Lost take today.
- **The main contact** must belong to the deal's organization. A request that breaks this is refused with a clear message.
- **Deleting:**
  - An organization: refused with 409 and the deal count if it has deals. Otherwise its contacts are unlinked and it's deleted.
  - A contact: their deals are unlinked, their activities deleted, then the contact.
  - A deal: its activities and stage changes are deleted, then the deal.
- **Lists** include what tables and dialogs need, worked out in one query each, with no query per row:
  - For organizations: contact count, deal count, open deal count and open value.
  - For contacts: organization name, deal count and activity count.
  - For deals: organization and contact names, expected revenue and whether it's late.
- **Single records** include the counts the delete dialogs need: an organization's contacts and deals, a contact's deals and activities, and a deal's activities and stage changes.
- **Timelines** merge activities and stage changes into one list, newest first. Each entry carries the record it's on.
- **Sample data:** `seed(size)` drops the tables, creates them again and fills them, all inside one transaction, so a running app never sees half the data. `size` is `sample` for `npm run seed` and first start, or `full` for the speed test. The data comes from `random.Random(42)` and Faker seeded the same way. The command line is `python -m accountable.seed [--size sample|full] [--db PATH]`.
- **The database connection** waits up to 15 seconds for a lock, so a seed running beside the app makes it wait rather than fail.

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
- 409 for a duplicate organization name, such as "An organization called Harbor Point Logistics already exists.", or a blocked delete.

Every error carries a plain-English message the frontend can show as it is.

## Frontend

| Address | Page |
|---|---|
| `/` | Dashboard |
| `/organizations`, `/organizations/:id` | Organizations table and page |
| `/contacts`, `/contacts/:id` | Contacts table and page |
| `/deals`, `/deals/:id` | Deals table and page |
| `/pipeline` | The board |
| anything else | Page not found |

- **Data.** TanStack Query fetches everything, with the refetch and instant-update rules in Conventions. A failed fetch is retried twice when the server can't be reached, then the app shows the server-down message.
- **No React StrictMode.** People only run the dev server, where StrictMode renders everything twice. At full volume that doubled the time for the board's totals to change after a drop.
- **Table rows** open their record on click, without being wrapped in a link, because a link inside a link is invalid. Clicks on a row's own links and buttons don't open the record.
- **The board** uses dnd-kit's sortable pattern across several columns, with a `DragOverlay` carrying the lifted card. The column-moving logic and the totals live in `lib/board.ts`, a plain function with unit tests.
- **The value field, pickers and forms** mirror the backend's checks in `lib/validation.ts`.
- **Vite** warms up the app's entry files when it starts, and pre-bundles every library, so it never reloads the page mid-session to bundle one.
- **Light and dark mode:**
  - `tokens.css` holds the light values on `:root` and the dark values on `:root[data-theme='dark']`. It also sets CSS `color-scheme` for each mode, so the browser's scrollbars and date and time pickers follow.
  - The mode is the `data-theme` attribute on `<html>`, and the choice is saved in local storage as `accountable.theme`, `light` or `dark`. Anything else, or storage that can't be read, means light mode. The toggle still works then, for that visit.
  - A few lines of script in `index.html` set the attribute before the app loads, so a dark page never shows light first.
  - The toggle sets the attribute and saves the choice. Nothing is fetched or re-rendered for it apart from the toggle itself, because every color comes from a token.
  - The charts give Recharts `var(--token)` colors, and Sonner's messages are styled with the tokens, so both follow the mode with no code of their own.
- **Shared components:**
  - DataTable, one for all three tables
  - RecordDialog, a form per record type
  - DeleteDialog
  - Timeline and LogActivity
  - StageChip and StatusChip
  - Money and DateText, which hold the formats
  - The four dashboard charts
  - ThemeToggle, at the bottom of the sidebar

## Visual design

### Color tokens

Every color in the app is a token in `frontend/src/styles/tokens.css`, with a light and a dark value. No other file names a color: not the charts, not white text, not shadows or backdrops. Light mode's values are the ones the app had before dark mode, so it looks the same.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F0F4F5` | `#04232E` | Page background |
| `--panel` | `#FFFFFF` | `#000000` | Panels, cards, tiles, the sidebar, dialogs, tables, floating surfaces |
| `--ink` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | Text and icons |
| `--ink-muted` | `#456C79` | `#7F9CA6` | Secondary text, column headings (5.7:1 on white; 7.2:1 on black) |
| `--ink-faint` | `#6A8994` | `#557481` | Placeholders and disabled text only |
| `--line` | `#E3EAEC` | `#1A3B47` | Table row dividers, input borders at rest, dark mode's floating edges |
| `--tint` | `#F5F8F9` | `#0A2F3B` | Row hover, secondary buttons, column background on the board |
| `--axis` | `#C9D5D9` | `#2C4F5B` | Chart axis lines |
| `--primary` | `#06D6A0` Sea Green | same | Primary buttons (Midnight text), Won, the main chart series |
| `--primary-hover` | `#05C793` | same | Primary buttons on hover |
| `--secondary` | `#FFC145` Marigold | same | Qualified, the second chart series |
| `--tertiary` | `#F78C6B` Coral | same | Proposal, Lead |
| `--info` | `#118AB2` Cerulean | same | New, focus rings |
| `--alert` | `#EF476F` Raspberry | same | Late, overdue, Delete buttons (white bold text) |
| `--alert-hover` | `#E0365F` | same | Delete buttons on hover |
| `--mist` | `#CDD8DB` Sea Mist | `#44555B` dim grey | Lost, neutral chips, input borders on hover, the board's drop outline |
| `--midnight` | `#073B4C` | same | Text on Sea Green, Marigold, Coral and light mode's Lost; Negotiation's fill in light mode |
| `--white` | `#FFFFFF` | same | Text on Cerulean, Raspberry and Negotiation |
| `--overlay` | Midnight at 28% | `#04232E` at 80% | The backdrop behind dialogs (decision 8) |

- **Text and icons on a bright fill** use `--midnight` or `--white`, never `--ink`, because `--ink` turns light in dark mode.
- **Shadows** are tokens too. In light mode they're Midnight at low opacity, as before. In dark mode they're black and barely show, so floating surfaces get a 1px `--line` edge instead (decision 8).

Text versions of the bright colors, for small text and links. In light mode each is at least 4.5:1 on white and `--bg`. In dark mode each is a lighter tint, at least 4.5:1 on black, `--bg` and `--tint`:

| Token | Light | Dark |
|---|---|---|
| `--primary-text` | `#037C5D` | `#4FE3BB` |
| `--secondary-text` | `#8A6825` | `#FFD27A` |
| `--tertiary-text` | `#A15B46` | `#FAA88E` |
| `--info-text` | `#0F7799` | `#5CBEDF` |
| `--alert-text` | `#C43A5B` | `#F57E9A` |

### Stage and status colors

Stages (decision 1):

| Stage | Fill | Text on the fill | In dark mode |
|---|---|---|---|
| New | Cerulean | white, bold | the same |
| Qualified | Marigold | Midnight | the same |
| Proposal | Coral | Midnight | the same |
| Negotiation | Midnight | white | `#2A6F87`, a lighter Midnight blue, with white text (5.6:1) |
| Won | Sea Green | Midnight | the same |
| Lost | Sea Mist | Midnight | `#44555B`, a dim grey, with Sea Mist text (5.4:1) |

In dark mode, Negotiation's fill is 3.7:1 on black, so its chips, dots and bars stay visible. Lost's is 2.7:1, quieter than every other stage, as Sea Mist is in light mode.

Contact statuses run from Coral to Sea Green as a contact warms up: Lead Coral, Qualified Marigold, Customer Sea Green, each with Midnight text, in both modes.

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
- **Panels** have no outline. They stand apart from the page by their fill: white with a faint shadow on the light page, and black on the dark one.
- **Shadows.** A dragged card gets a deeper shadow. In dark mode shadows barely show, and floating surfaces get a 1px `--line` edge instead (decision 8).
- **Borders.** No panel has a border on one edge, and the top of the page has no rule under it. Late cards are marked by their label and date color, not a colored stripe.
- **Inputs** have a 1px `--line` border, with a 2px Cerulean focus ring that every focusable element shares.
- **Buttons:**
  - Primary: Sea Green with Midnight text, in both modes.
  - Secondary: `--tint` with `--ink` text.
  - Destructive: Raspberry with white bold text, in both modes.
  - Icon buttons have no fill until hovered.
  - The mode toggle looks like a sidebar section link: an icon and its label, with no fill until hovered.
- **Table rows** are 44px tall, with `--line` dividers.

### Charts

- **Every color comes from a token,** so the charts follow the mode.
- **Gridlines** are horizontal and faint (`--line`), with no chart border and no 3D.
- **Axes** have 12px muted labels and shortened money, such as `$40k`, and `--axis` lines.
- **Tooltips** are `--panel` surfaces with the exact amount and count, with dark mode's edge.
- **The revenue line** is Sea Green, 2.5px, with a flat light fill below at most. It uses no gradient. Its dots are ringed in the panel color.
- **The bar chart** shows won in Sea Green and lost in the Lost color: Sea Mist, or dim grey in dark mode.
- **Funnel and pipeline bars** use the stage colors. They're plain HTML bars; Recharts draws the line and bar charts.
- **Every chart** has a title that says what it shows, such as "Revenue won, last 12 months".

### Motion

- Most changes take 150 to 200ms.
- A dropped card slides into place, and the totals count to their new value.
- The lifted card isn't tilted, and the cards around a dropped one don't animate their move. The tilt confused keyboard moves between columns, and the neighbours' animation briefly drew a card above its column.
- With the system's reduce-motion setting on, everything changes at once.
- Switching between light and dark mode changes every color at once, with no transition, whatever the reduce-motion setting.

### Words

Plain business English, short labels, sentence case and no exclamation marks.

- **Buttons:** Add organization, Add contact, Add deal, Log activity, Save, Cancel, Delete, Edit, Mark done, Dark mode, Light mode.
- **Messages:** "Deal added", "Changes saved", "Contact deleted", "Activity logged".
- **Empty states:** "No activity yet. Log a call, email or note to start the timeline." and "No deals at this stage."
- **Errors** say what to do: "Enter a value in US dollars", "Pick an organization".

## Screens

- **Shell.** The sidebar holds the product name, a one-line tagline in Instrument Serif and the five sections, with the mode toggle at its bottom. The page area holds the page title with its main action on the right, then the content on the `--bg` background.
- **Dashboard.** The summary line and the four figures across the top. Below them, the revenue line and the follow-ups side by side. Then the bar chart, the funnel and the open pipeline. Then recent activity.
- **Tables.** One white panel (black in dark mode) with the search box, the filter and the count above the rows, and the Add button in the page header.
- **Record pages.** The header with actions, then two columns: details, figures and linked records on the left, and Log activity with the timeline on the right.
- **Pipeline.** The board's totals in the page header, then six columns across the full width, each a `--tint` lane of cards in the panel color.

## Design reference

The shell and dashboard follow mockup A (`docs/mockups/a-dashboard.png`), and the board follows mockup C (`docs/mockups/c-pipeline.png`), inside A's shell. `docs/mockups/` also holds mockup B and the HTML behind each one, with the sample data (`mockup.js`) and brand tokens (`tokens.css`) they share. A's dashboard was chosen because the four figures sit across the top as separate tiles and the revenue chart is the largest thing on the page. C's board was chosen because it looks less busy than the others.

The mockups are all light mode. Dark mode has no mockup: it's the same layouts with the dark tokens, under the rules in Color tokens and decision 8. Wherever the notes below say white, dark mode has black.

**The shell and the dashboard, from A:**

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

**Where they meet:** the app has one shell, so the board uses A's white sidebar. C's sidebar on the page background isn't used, which puts the board 8px further right than in C.

## Security

- **The backend listens on 127.0.0.1 only.** There's no sign-in because nothing beyond this computer can reach it.
- **It answers only requests addressed to this computer.** A request whose Host isn't `127.0.0.1`, `localhost` or `[::1]` is refused with 400, so a web page can't reach the backend through the browser by pointing its own domain at 127.0.0.1 (DNS rebinding). Vite's proxy passes on the browser's Host, which is one of these.
- **Every input is checked** by Pydantic, and every database statement is built by SQLAlchemy Core, never from strings.
- **Shown text is escaped** by React, and no stored text is ever rendered as HTML.
- **Website links** are only `http` or `https`, and they open with `rel="noopener noreferrer"`. Email addresses are encoded into their mailto links, so an address can't add fields such as `cc` or `subject`.
- **No secrets.** Accountable has no secrets or keys. `npm run check` scans the git history and the working tree with gitleaks, and the pre-commit hook scans each commit's staged changes; only the git-ignored `.env` may hold secrets. Claude Code's hooks stop it from editing `.env`.

## Testing

`npm test` runs three suites in turn, carrying on after a failure, then prints a PASS or FAIL summary and exits 1 if any failed. The backend and frontend unit tests must each cover at least 80% of their code (statements and branches for the backend; statements, branches, functions and lines for the frontend).

### Backend unit tests (pytest, `backend/tests/`)

Each test gets a fresh database file in a temporary folder, and today fixed at Thursday, December 3, 2026, 3:00 PM. Each dashboard figure is tested against a small hand-worked data set, not the sample data.

| File | Covers |
|---|---|
| `test_meta.py` | Today's date and the six stages with their labels and usual probabilities |
| `test_records.py` | Create, read, list, update and delete for each record; the lists' figures; lateness |
| `test_validation.py` | Required fields, ranges, emails, stages and statuses give 422 with their messages; a null for a field every record needs; websites; duplicate names give 409; unknown ids give 404; an activity on both or neither record |
| `test_main_contact.py` | Decision 3 |
| `test_deletes.py` | Each delete rule, with no row left pointing to a deleted record |
| `test_stage_changes.py` | Probabilities, close dates (decision 4), stage-change entries, and the form's own probability and close date |
| `test_positions.py` | Dropping before a card or at the bottom, moves within a column, renumbering, Won with older deals hidden, new deals at the top |
| `test_activities.py` | Logging, editing, marking done, and the overdue and due windows at their edges |
| `test_timelines.py` | Each timeline's contents and order, ties broken by save order, each entry once |
| `test_dashboard.py` | Every dashboard figure, including a half that rounds up, the funnel's edge cases and the 12-month window |
| `test_seed.py` | The sample data's exact counts and promises, repeatability, the `full` size, and rebuilding an older schema |
| `test_persistence.py` | Data survives a new engine on the same file; a missing file is created and seeded, an existing one left alone |
| `test_hosts.py` | Requests to this computer's host names are answered, and any other host is refused |

### Frontend unit tests (Vitest, beside the code)

| File | Covers |
|---|---|
| `lib/format.test.ts` | Money, axis money, counts and percentages, dates, months, timeline times, date and time fields, and mailto links |
| `lib/expected.test.ts` | The same expected-revenue cases as `test_dashboard.py` |
| `lib/board.test.ts` | Moving cards between and within columns, the stage, probability and lateness a move gives, the totals, and undoing one move on its own |
| `lib/meta.test.tsx` | The stages and statuses from the server, and the fallbacks before it answers |
| `lib/validation.test.ts` | Money typed into the value field, emails, websites and optional text |
| `lib/motion.test.ts` | Following the system's reduce-motion setting |
| `lib/theme.test.ts` | Reading the page's mode, switching it, saving the choice, and carrying on when storage fails |
| `styles/tokens.test.ts` | Every token has a light and a dark value; the text tokens meet their contrast in both modes; no other file under `src/` names a color |
| `api/client.test.ts` | JSON requests and replies, error messages, and the server-down flag |
| `api/queryClient.test.ts` | What a change marks stale, and no retries on an error reply |
| `api/hooks.test.ts` | Fetching a record only when wanted, saving activities, a follow-up marked done at once and put back on failure, and undoing one follow-up marked done |
| `App.test.tsx`, `main.test.tsx` | Every address, Page not found, the sidebar's links, waiting for the server's today, and starting on the dashboard |
| `components/AppShell.test.tsx`, `components/ServerDown.test.tsx` | The server-down message after three failed tries |
| `components/DataTable.test.tsx` | Search, the count, sort, the empty state, filter counts and the search-all offer |
| `components/forms.test.tsx` | Each form's checks, the main contact picker and decision 3, stage defaults, context, duplicate names, the value field, and Log activity's time |
| `components/RecordDialog.test.tsx` | Focus on the first field, Escape and Cancel, saving once, labels, and errors beside their field |
| `components/formErrors.test.ts` | Where a failed save's messages go |
| `components/DeleteDialog.test.tsx` | Each record's wording with real counts, zero counts left out, Close only when blocked, and focus |
| `components/Timeline.test.tsx` | Loading and empty states, editing and deleting an activity, and the done checkbox changing at once and going back on failure |
| `components/Sidebar.test.tsx` | The five sections in order, with the current one marked |
| `components/ThemeToggle.test.tsx` | Its label in each mode, and switching |
| `components/chips.test.tsx` and the other small components | Stage, status and Late labels, the stage progress, money, dates and times, counting figures, figure tiles and page headers |
| `pages/Organizations.test.tsx`, `pages/Contacts.test.tsx`, `pages/Deals.test.tsx` | Each table's columns, links, filters, search and sort, and adding, editing and deleting from it |
| `pages/OrganizationPage.test.tsx`, `pages/ContactPage.test.tsx`, `pages/DealPage.test.tsx` | Each record page's header, figures, details, short tables and timeline, and its add, edit, delete and Log activity |
| `pages/Dashboard.test.tsx` | The figures, the panel titles, a follow-up marked done, and Add deal |
| `pages/Pipeline.test.tsx`, `pages/NotFound.test.tsx` | The board page while it loads, and an unknown address |
| `pipeline/Board.test.tsx` | The columns, totals and cards, opening a deal by click and Enter, adding in a column, and keyboard moves |
| `pipeline/useBoardMove.test.tsx` | A move shown at once and then sent, quick moves sent in order, and a failed move put back on its own |
| `dashboard/FollowUps.test.tsx` | The three groups in order, and the empty message |
| `dashboard/RevenueLine.test.tsx`, `dashboard/WonLostBars.test.tsx` | Month labels, the highest and current month, and the exact figures on hover and from the keyboard |
| `dashboard/Funnel.test.tsx`, `dashboard/OpenPipeline.test.tsx`, `dashboard/RecentActivity.test.tsx` | The funnel's shares, the open pipeline's link to the board, and recent activity |

### End-to-end tests (Playwright Test, installed Chrome, `e2e/`)

They start their own servers on ports 8100 and 5180 with their own database (`tmp/e2e.db`), on one worker with no retries. Every test starts from freshly seeded sample data, and today is frozen at December 3, 2026, 3:00 PM in both the backend (`ACCOUNTABLE_TODAY`) and the browser (Playwright's `setFixedTime`). Every test fails on a console error or warning, apart from failed requests a test causes on purpose and names. A leftover `.only` fails the run.

| File | Covers |
|---|---|
| `app.spec.ts` | Opening on the dashboard with sample data, the sidebar, addresses, refresh and Back, and the server-down message |
| `organizations.spec.ts` | Add, search, sort, edit and delete, kept after a refresh; the blocked delete; duplicate names; the organization page; the seed command bringing data back |
| `contacts.spec.ts` | Add a lead and change their status, search and sort, the status filter, delete, and the contact page |
| `deals.spec.ts` | Add, edit and delete, the Open filter with late deals first, searching all deals, and a stage change in the form |
| `pipeline.spec.ts` | Dragging with mouse steps, Won's close date, places kept after a refresh, totals before the reply, a failed move, the keyboard, click and Enter, quick drags, adding in a column, late cards and the 30-day columns |
| `timelines.spec.ts` | A logged follow-up in the timeline and on the dashboard, marking it done, a stage change in every rolled-up timeline and recent activity, editing and deleting an activity |
| `dashboard.spec.ts` | The figures against `/api/dashboard`, a deal won and an overdue follow-up changing them, the charts, the hover, and the open pipeline's link |
| `pages.spec.ts` | Every section and a record page of each kind, with a clean console and the brand fonts in use |
| `theme.spec.ts` | Light by default, and light when an unknown value is saved; the toggle switching the page's colors, all at once; the choice kept after a reload and on another page; no flash of light mode on load; every section, a dialog and a message in dark mode, with a clean console |
| `speed.spec.ts` | The speed targets at full volume, measured inside the page |

### Checks by eye

Not automated: the dashboard and the board compared with the design reference at 1440 by 900, the same two in dark mode checked against the dark tokens and decision 8, and someone using every section and action in Chrome with the console open, in both modes.

The ui-check subagent (`.claude/agents/ui-check.md`) can make a first pass: it screenshots each page of the running app in both modes into `.playwright-mcp/`, reads the console, and reports what's off-brand, broken or different from this spec. It doesn't replace the person's check.
