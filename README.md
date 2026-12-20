# Traceboard

[Open the live demo](https://abanxiddiqui.github.io/traceboard/)

Open QA-008 to try retesting, or add a new issue. Filters, activity notes and CSV exports work in the browser. Changes stay in this browser only. Use fictional data. The instructions below run the full Node.js and SQLite version locally.

A local QA issue tracker for a release test cycle. Switch between board and list views, filter bugs by severity and assignee, capture reproduction steps, review test notes and export matching issues to CSV.

## Start

With Node.js 24 or newer, run `npm test` then `npm start`. Open http://127.0.0.1:3100. No package installation, tokens or cloud database needed. The public demo uses a separate browser storage adapter.

The first run adds ten fictional e-commerce issues. Set SEED=0 before starting to skip samples on an empty database. PORT and DB_FILE override the defaults of 3100 and traceboard.sqlite. Tests use an in-memory database.

## Walkthrough

- Search for QA-002. Open the checkout issue and assign it to a developer.
- Move it from Open to In progress, then to Retest. Record evidence before closing it or returning it to development.
- Reopen a closed issue with a reason. Check the activity log. Each change records a timestamp and changed fields.
- Choose High severity, switch to List and export the selection. Summary counts always cover the whole workspace.

## Design decisions

SQLite transactions keep changes and activity events together. PATCH requests must supply the revision loaded by GET, so a stale tab receives a conflict instead of overwriting another edit. The server enforces legal transitions and required evidence. CSV export quotes fields and guards against spreadsheet formulas.

This portfolio project is a single local workspace with no login. Assignee names are labels. Use fictional data. A shared deployment needs authentication, project permissions, secure transport, backup and retention policies. DM Sans licensing is in OFL.txt.
