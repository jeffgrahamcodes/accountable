# Spec: App shell

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers the app shell: the sidebar, addresses, Page not found, screen widths and the server-down message. Light and dark mode are in `theme.md`.

---

# Part 1: Requirements

## App shell

- A sidebar lists the five sections in this order: Dashboard, Organizations, Contacts, Deals, Pipeline. It groups them under Sales, leaving room for the modules a Business OS adds later. The current section is marked.
- The app opens on the dashboard.
- Every section and every record page has its own address, so a refresh keeps your place and the browser's Back button works.
- An address that isn't a page shows "Page not found", with a link to the dashboard.
- It's designed for screens 1280 pixels wide and up. Down to 1024 pixels everything still works, and the board scrolls sideways.
- When the backend can't be reached, a message says so: "Can't reach the Accountable server. Check it's still running, then refresh."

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

## Screens

- **Shell.** The sidebar holds the product name, a one-line tagline in Instrument Serif and the five sections, with the mode toggle at its bottom. The page area holds the page title with its main action on the right, then the content on the `--bg` background.

## Design reference

The mockups, and why they were chosen, are in `design.md`.

**The shell, from A:**

- A white sidebar with the product name in Instrument Sans and the tagline in the serif. The current section is filled with `--bg`, and its icon is in `--primary-text`.
- The serif is used only for the tagline and the summary line.
