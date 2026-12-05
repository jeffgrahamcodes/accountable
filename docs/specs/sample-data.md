# Spec: Sample data

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers the sample data, the full-volume data set (decision 5) the seed that makes them, and when a database gets them.

## Decisions

5\. **How much sample data.** The speed target's volume (500 organizations, 2,000 contacts, 1,000 deals, 10,000 activities) is more than one salesperson's year. The sample data is one realistic book of business, about 60 organizations, 180 contacts, 200 deals and 1,200 activities. A separate full-volume data set, made the same way, is used only by a test that proves the app stays quick.

### Smaller rules

- **The sample data ages.** It's dated relative to the day it's made, so a follow-up due tomorrow is overdue next week. `npm run seed` brings a local file back to the present. The team's copy on Supabase is never refreshed: it ages, and real work takes its place. The tests fix today to a known date.
- **The sample data's websites and emails use the reserved `.example` domain,** so no link leads to a real company. All organization and people names are made up.
- **The sample data has no author** (decision 9). Its records, activities and stage changes have no `created_by`, `updated_by` or `changed_by`. A record page says "Added with the sample data.", and its timeline entries show no name.

---

# Part 1: Requirements

## Sample data

The salesperson is an account executive at a small B2B software company, selling annual subscriptions and implementation work to mid-sized businesses. A new database, the team's on Supabase or a local file, starts with it, so every screen looks alive on first start.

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

---

# Part 2: Design

## Backend rules

- **Sample data.** The data comes from `random.Random(42)` and Faker seeded the same way. It fills a database in two ways:
  - **First start** on a new database (`running.md`), on Postgres or SQLite: the `sample` size is added in the same transaction as the migrations that built the tables, so a start that fails half-way leaves a new database to try again.
  - **`seed(size)`**, on SQLite only, drops the local file's tables, builds them again with the migrations and fills them, all inside one transaction, so a running app never sees half the data. `size` is `sample` for `npm run seed`, or `full` for the speed test. The command line is `python -m accountable.seed [--size sample|full] [--db PATH]`. It stops when `DATABASE_URL` points at Postgres, and `seed()` itself refuses a Postgres database, so no way through it reaches the team's data.
- **Ids.** The sample data sets its own ids. On Postgres, filling a database then moves each table's id sequence past its largest id, so the first record someone adds doesn't clash with a sample one. SQLite needs nothing: it numbers from the largest id.
