# Lookout

A Home Screen web app for shopping several stores in one place. It learns what you like, and speaks up only when a
sale is worth a look.

- `config/watches.json` lists the stores, who they are for, and each store's bar.
- `src/adapters/` reads a store. `src/rules/` decides what counts. `src/state.mjs` decides whether it is news.
- `src/collect.mjs` runs daily and writes the catalogue to `site/data/` (published, not kept here: yesterday's copy is read back from the app). `src/send.mjs` sends the notifications.
- `site/features.js` has a switch for each newer part of the app. `site/taste.js` picks suggestions on the phone itself.
- `backend/Code.gs` is the Google Apps Script that stores phones, store requests and feedback in a private Sheet.
- `npm test` runs everything and fails on any failure. `COSTS.md` lists every piece and its price: zero.

To go back: tag `v1.0` is the first version, before the full shop.

Stores are read gently: one request at a time where a store is touchy, no second try after a refusal, and nothing asked
again within 10 hours. `gh workflow run "Daily check" -f full=true` reads everything anyway.

To add a store: write an adapter that returns the same fields as the existing two, add it to
`src/adapters/index.mjs`, and add an entry to `config/watches.json`.

Phone subscriptions and keys live in the private Sheet and in repository secrets, never in this repository.
