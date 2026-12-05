# Spec: Sign-in and people

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers signing in and out, staying signed in, how the backend checks who's asking, who gets in (decision 13), people's names and initials, who added and changed each record (decision 9), and the stand-in sign-in that the tests and `npm run dev:local` use (decision 11). The menu that holds Sign out is in `shell.md`, and the security rules are in `security.md`.

## Decisions

9\. **What counts as a change.** "Who last changed it" could mean anyone whose action touched the row. It means the last person to save the record itself: through its form, by marking an activity done or not done, or, for a deal, by moving its card. Side effects don't count: renumbering the other cards in a column, unlinking contacts from an organization being deleted, or clearing the main contact of deals whose contact is deleted. `updated_by` stays empty until someone changes the record after adding it, so a record shows "Last changed by" only once that has happened. Records, activities and stage changes made by the sample data have no author: a record page says "Added with the sample data.", and their timeline entries show no name.

11\. **Signing in without Supabase.** The end-to-end tests, `npm run dev:local` and ui-check have to sign in, but must never touch Supabase or use anyone's real password, and CI has no secrets. So a stand-in for Supabase Auth, `scripts/stand-in-auth.mjs`, answers the same few requests Supabase Auth does, for three test people and an outsider who has no access, with one test password written in the script. It makes a new signing key each time it starts and publishes it the way Supabase does. The backend has no test switch: it trusts only the keys published at its own `SUPABASE_URL`, so on Render, where that's the real project, a stand-in token is refused like any other bad token.

13\. **Who gets in.** A valid Supabase token proves only that someone has an account in the Supabase project. Supabase lets anyone make one through its Auth API unless sign-ups are turned off, and all it takes is the publishable key, which is public in the frontend. So the backend also needs `accountable_access: true` in the token's `app_metadata`, which only an admin can set: a person can change their own `user_metadata`, but not their `app_metadata`. Whoever adds a person gives them access (`docs/STATUS.md`, Adding people). Sign-ups are turned off in the Supabase project too, so strangers can't make an account at all, but the backend doesn't rely on that setting.

### Smaller rules

- **A person's name** is the `display_name` in their Supabase user metadata, set when they're added in Supabase's dashboard. Someone without one goes by their email, everywhere a name shows.
- **Initials** come from the name the same way as a main contact's on a card: the first letters of the first and last words, or the first two letters of a one-word name. Someone without a display name gets the first letter of their email, as a capital.
- **A name change** in Supabase shows once that person uses Accountable with a renewed token, within the hour. The backend learns names only from tokens.
- **Names stay** after someone is removed from Supabase: what they added still shows their name. They can no longer sign in, and their open session ends when its token next needs renewing.
- **Taking access away** in Supabase stops someone within the hour: their next renewed token has no access flag, so the backend refuses it and their session ends (decision 13).
- **Everyone can do everything.** There are no roles: anyone who can sign in can add, change and delete any record.

### Worth knowing

- **Tokens are checked without calling Supabase.** Supabase signs its access tokens with an ES256 key and publishes its keys at `/auth/v1/.well-known/jwks.json`. The backend fetches them once, keeps them, and fetches again only when a token names a key it doesn't hold, so checking a request costs no network time. It fetches at most once a minute, so tokens naming made-up keys can't make it call Supabase on every request. A fetch that fails keeps the keys it already holds, and is tried again after 5 seconds, so a moment offline, as when Render wakes the service, doesn't last a minute.
- **A wrong password is a failed request.** Supabase answers it with 400, which Chrome logs as a console error. It's the one failed request a person can cause in normal use, and the test that types a wrong password names it.

---

# Part 1: Requirements

## Signing in

- **Signed out, every address shows the sign-in screen,** and nothing else of the app: no sidebar, top bar or data. The address stays as it is, so signing in opens the page that was asked for.
- **The screen** has the product name and tagline, Email and Password fields, and a Sign in button. Under it: "No account? Ask whoever runs Accountable to add you." There's no sign-up, Google sign-in, magic link or password reset. People are added, and given access, in Supabase (decision 13).
- **Checks before sending.** An empty field shows "Enter your email" or "Enter your password" beside it, and nothing is sent.
- **While signing in** the button reads "Signing in" and can't be pressed again.
- **Errors** show above the button:
  - a wrong email or password: "That email and password don't match an account."
  - too many tries: "Too many tries. Wait a few minutes, then try again."
  - Supabase can't be reached: "Can't reach the sign-in service. Check your internet connection, then try again."
- **Without access.** Someone who can sign in to the Supabase project but hasn't been given access (decision 13) gets past Supabase, but the backend refuses the app's first request, the session ends, and the sign-in screen says: "This account hasn't been given access to Accountable. Ask whoever runs it to add you."
- **Signed in, everything works as before.**

## Staying signed in

- **The session is kept in the browser,** so a refresh, a restart or a new tab keeps you signed in until you sign out.
- **The access token is renewed** before it expires while the app is open, and on opening when it has already expired, so no request goes out with an expired token.
- **When the session can't be renewed,** for example because the person was removed in Supabase, the app shows the sign-in screen with "Your session has ended. Sign in again." When Supabase can't be reached at all, as just after a laptop wakes, the session is kept and the renewal tried again 15 seconds later. Meanwhile no request goes out with a token that has expired: it fails with "Can't reach the sign-in service. Check your internet connection, then try again."
- **Tabs share the session.** Signing in or out in one tab does the same in the others at once.

## Signing out

- **Sign out** is in the menu under your initials (`shell.md`). It ends this browser's session at Supabase, leaving the person's sessions on their other devices, forgets it in the browser, drops every piece of data the app was holding, and shows the sign-in screen. The next person to sign in on that browser never sees the last one's data, even for a moment.
- **The theme stays.** It belongs to the browser, not the person (`theme.md`).

## Who did what

- **Each organization, contact, deal and activity** records who added it and who last changed it (decision 9). **Each stage change** records who moved the deal, by dragging its card or in its form.
- **Record pages** show it under the header: "Added by Priya Shah." and, once someone has changed the record, "Last changed by Tom Becker."
- **Timeline entries** show who logged the activity or moved the deal, after the entry's time. So do the entries in the dashboard's recent activity.
- **The tables, cards and pickers** don't show who.

---

# Part 2: Design

## Conventions

Both ends follow these.

- **The person comes from the token,** never from the request. No request field can say who did something, and the backend ignores any that tries.
- **Names, not ids, go to the frontend.** Replies carry a person's name (their display name, or their email when they have none), worked out by the backend in one place.

## Data model

Every table also has `created_at` and `updated_at`. The indexes and check constraints are in `architecture.md`.

**people**

| Column | Type | Notes |
|---|---|---|
| id | text, primary key | the person's Supabase user id, a UUID, from the token's `sub` |
| email | text, required | from the token |
| display_name | text | from the token's `user_metadata.display_name`; empty when they have none |

`people` is the one table whose `id` isn't an integer. The columns that record who did what, `created_by` and `updated_by` on organizations, contacts, deals and activities, and `changed_by` on stage changes, refer to it, and are empty for the sample data. They're listed with each table in its area's file.

## Backend rules

- **Every request is checked.** Every route under `/api` needs an `Authorization: Bearer <access token>` header. The token must:
  - be signed with one of the keys published at `SUPABASE_URL/auth/v1/.well-known/jwks.json`
  - have `iss` equal to `SUPABASE_URL/auth/v1` and `aud` equal to `authenticated`
  - not have expired by the real clock, never the app's clock, which the tests freeze, allowing 30 seconds for clocks that differ
  - carry a `sub` and an `email`
  - have `accountable_access` set to `true` in its `app_metadata` (decision 13)

  Otherwise the reply is 401 with "Sign in to continue.", and nothing else happens. A token that passes every other check but has no access gets 401 with "This account hasn't been given access to Accountable. Ask whoever runs it to add you." instead, and no people row is added for them. It's a 401 rather than a 403 because the app ends the session on a 401 and shows its message, which is what that person needs.
- **When the keys can't be fetched,** because Supabase can't be reached or its reply is unusable, a token naming a key the backend doesn't hold may still be good. So the reply is 503 with "Can't check your sign-in just now. Try again in a moment.", not a 401, and the app keeps the session.
- **People rows** are added the first time someone with access makes a request, and updated when the email or display name in their token differs from the row. The backend remembers what each row holds, for each database, so most requests neither read nor write `people`. Each change still checks its person's row inside its own transaction, because a seed can drop the rows under a running backend, and a first insert that loses a race to another request becomes an update.
- **Recording who.** Adding a record sets `created_by` to the person and leaves `updated_by` empty. A change (decision 9) sets `updated_by`. A stage change's `changed_by` is whoever moved the deal.
- **Replies.** A single organization, contact or deal includes `added_by` and `changed_by`: names, or null for the sample data and for a record nobody has changed. Every timeline entry includes `by`: the name of who logged it or moved the deal, or null for the sample data.

## API

Paths are under `/api`. Every route needs the signed-in person's token. The rest of the API, and its errors, are in `architecture.md`.

| Method and path | What it does |
|---|---|
| `GET /me` | The signed-in person: their id, email and name |

## Frontend

- **Signing in talks to Supabase Auth's REST API with `fetch`,** so the browser needs no Supabase library. It uses three requests, each with the publishable key in the `apikey` header:
  - `POST /auth/v1/token?grant_type=password` to sign in
  - `POST /auth/v1/token?grant_type=refresh_token` to renew the access token
  - `POST /auth/v1/logout?scope=local` to sign out
- **The two settings reach the browser at build time.** Vite's config passes `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in by name, so nothing else in the environment can reach the bundle.
- **The session** (the access token, refresh token, expiry and person) is kept in local storage as `accountable.session`. The expiry is worked out when the token arrives, as the browser's time plus the token's `expires_in`, and renewal is timed from it a minute early. So a browser whose clock is wrong, or frozen as in the end-to-end tests, still renews on time. Other tabs learn of a new session, or of signing out, from the `storage` event.
- **Nothing waits on the network before the sign-in screen.** With no session saved, the app shows it straight away, and sends nothing to `/api`, not even `GET /meta`.
- **The API client** adds the access token to every request, and never one that has expired. A 401 reply isn't retried: it ends the session and shows the sign-in screen with its message, unless the session has moved on since the request went out, renewed or signed in again in this tab or another. That session is still good, so it stays. Any other error, a 503 included, leaves the session as it is.
- **Signing out** clears TanStack Query's whole cache.
- **Initials** are worked out in `lib/format.ts`, beside the main contact's.

## Stand-in sign-in

(decision 11)

- **`scripts/stand-in-auth.mjs`** is a Node script with no dependencies. It answers the JWKS address and the three requests the frontend makes, in the shape Supabase Auth does, including its 400 reply to a wrong password. Its tokens last an hour, as Supabase's do, and carry the same claims. Like Supabase, it gives a refresh token used again within 10 seconds the current one, so two tabs renewing at once both stay signed in. The test that renews a token hands the browser a session that expires a minute and a second after the tests' today, so it renews a second later, and the stand-in needs no setting for it.
- **Its people:**

  | Name | Email |
  |---|---|
  | Priya Shah | `priya@accountable.example` |
  | Tom Becker | `tom@accountable.example` |
  | (no display name) | `jo@accountable.example` |

  Their tokens carry the access flag. **The outsider,** Sam Ortiz (`outsider@accountable.example`), signs in the same way, but their tokens don't, as a stranger who signed themselves up wouldn't (decision 13). All four share one test password, written in the script and in `docs/STATUS.md`.
- **Its port** is 8001 for `npm run dev:local` and 8101 for the end-to-end tests, and `SUPABASE_URL` points at it in both.

## Screens

- **Sign-in screen.** One panel, 400px wide, centred on the `--bg` page, in the panel color with the panel's corners and shadow. In it, top to bottom: the mark and product name, the tagline in Instrument Serif, the Email and Password fields, any error in `--alert-text`, and a full-width primary Sign in button. The no-account line sits under the panel in `--ink-muted`. It follows the saved theme.
- **Who, on a record page:** one line under the header, in 14px `--ink-muted`: "Added by Priya Shah. Last changed by Tom Becker."
- **Who, on a timeline entry:** the name follows the time in the same muted text, after a middle dot: "Today, 10:30 AM · Priya Shah".
