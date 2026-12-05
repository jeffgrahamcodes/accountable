# Spec: Security

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers security: what the backend answers, how input and shown text are checked, links, and secrets.

---

# Part 2: Design

## Security

- **The backend listens on 127.0.0.1 only.** There's no sign-in because nothing beyond this computer can reach it.
- **It answers only requests addressed to this computer.** A request whose Host isn't `127.0.0.1`, `localhost` or `[::1]` is refused with 400, so a web page can't reach the backend through the browser by pointing its own domain at 127.0.0.1 (DNS rebinding). Vite's proxy passes on the browser's Host, which is one of these.
- **Every input is checked** by Pydantic, and every database statement is built by SQLAlchemy Core, never from strings.
- **Shown text is escaped** by React, and no stored text is ever rendered as HTML.
- **Website links** are only `http` or `https`, and they open with `rel="noopener noreferrer"`. Email addresses are encoded into their mailto links, so an address can't add fields such as `cc` or `subject`.
- **No secrets.** Accountable has no secrets or keys. `npm run check` scans the git history and the working tree with gitleaks, and the pre-commit hook scans each commit's staged changes; only the git-ignored `.env` may hold secrets. Claude Code's hooks stop it from editing `.env`.
