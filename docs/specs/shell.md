# Spec: App shell

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers the app shell: the sidebar, the top bar and the menu under your initials, addresses, Page not found, screen widths and the server-down message. The sign-in screen is in `auth.md`, search in `search.md`, and light and dark mode in `theme.md`.

---

# Part 1: Requirements

## App shell

- A sidebar lists the five sections in this order: Dashboard, Organizations, Contacts, Deals, Pipeline. It groups them under Sales, leaving room for the modules a Business OS adds later. The current section is marked.
- **The top bar** runs across the top of every page, above the page title. The search box (`search.md`) is on its left, and your initials are on its right.
- **The menu under your initials** opens on a click, or on Enter or Space when the initials have focus. Top to bottom it holds:
  - your name, and your email under it (just the email when you have no display name)
  - the theme: Light, Dark or System, with a check by the current choice (`theme.md`)
  - Sign out (`auth.md`)

  The arrow keys move through it, and Escape, a click outside or a choice closes it.
- Signed out, every address shows the sign-in screen instead (`auth.md`), with no sidebar or top bar.
- The app opens on the dashboard.
- Every section and every record page has its own address, so a refresh keeps your place and the browser's Back button works.
- An address that isn't a page shows "Page not found", with a link to the dashboard.
- It's designed for screens 1280 pixels wide and up. Down to 1024 pixels everything still works, and the board scrolls sideways.
- When the backend can't be reached, a message says so: "Can't reach the Accountable server. Check your internet connection, then refresh."

---

# Part 2: Design

## Frontend

| Address | Page |
|---|---|
| `/` | Dashboard |
| `/organizations`, `/organizations/:id` | Organizations table and page |
| `/contacts`, `/contacts/:id` | Contacts table and page |
| `/deals`, `/deals/:id` | Deals table and page |
| `/pipeline` | The board |
| anything else | Page not found |

The sign-in screen has no address of its own: signed out, it takes the place of whichever page the address names.

- **The menu** is a Radix dropdown menu, with the theme as a radio group, so the keyboard and focus work as they do in the other menus.

## Screens

- **Shell.** The sidebar holds the product name, a one-line tagline in Instrument Serif and the five sections. The page area holds the top bar, then the page title with its main action on the right, then the content, all on the `--bg` background.
- **Top bar.** 40px tall, straight on the page background with no rule under it, and 24px above the page title. The search box is at its left. At its right, your initials sit in a 36px circle filled with Cerulean, in white bold 13px text.
- **Menu.** A floating panel 240px wide, lined up with the right edge of the initials. Your name is in 14px 600 and your email in 12px `--ink-muted`. "Theme" is a 12px 600 muted label over the three choices, each with its Lucide icon: Sun, Moon and Monitor. Sign out has the LogOut icon. A `--line` rule separates the three parts.

## Design reference

The mockups, and why they were chosen, are in `design.md`.

**The shell, from A:**

- A white sidebar with the product name in Instrument Sans and the tagline in the serif. The current section is filled with `--bg`, and its icon is in `--primary-text`.
- The serif is used only for the tagline and the summary line.

**Where it differs from A:** A has no top bar. The top bar and its gap add 64px above the page title, so everything below sits 64px lower than in A, and the board 64px lower than in C. A's mode toggle at the bottom of the sidebar is gone: the theme is in the menu.
