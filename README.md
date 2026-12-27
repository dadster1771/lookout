# Lookout

A Home Screen web app that speaks up only when a watched store has a sale worth a look.

- `config/watches.json` lists the stores, who they are for, and each store's bar.
- `src/adapters/` reads a store. `src/rules/` decides what counts. `src/state.mjs` decides whether it is news.
- `src/collect.mjs` runs daily and writes `site/data/deals.json`. `src/send.mjs` sends the notifications.
- `backend/Code.gs` is the Google Apps Script that stores phones and store requests in a private Sheet.
- `npm test` runs everything and fails on any failure. `COSTS.md` lists every piece and its price: zero.

To add a store: write an adapter that returns the same fields as the existing two, add it to
`src/adapters/index.mjs`, and add an entry to `config/watches.json`.

Phone subscriptions and keys live in the private Sheet and in repository secrets, never in this repository.
