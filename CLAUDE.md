# Ledger — notes for Claude

Read this first in any chat about Ledger. The full handover is imported below.

## The setup (Bailey's rules, same as Jot; Nov 2026)
1. **This repo IS the app.** GitHub Pages serves `main` at
   https://baileywalsh-maker.github.io/LEDGER/. No zips, no uploads, no Netlify.
2. **Claude pushes straight to `main`.** Bailey never touches the laptop; he opens the app
   on his phone and it updates.
3. **Before any change: pull the latest and read the recent commits** (`git log`, plus the
   diffs of any not made by Claude). **Muse** (Bailey's other assistant) runs Ledger day to
   day through the private `LEDGER-sync` repo and **can also change this code**. Never assume
   the code is where you left it. Build on what's live, keep Muse's changes, and mention them
   to Bailey in one line. If one clashes with the plan, ask him first.
4. **Pull again right before pushing**, so nothing Muse did in the meantime is lost.
5. **Every update:** run all the tests (below), add tests for anything new, bump `sw.js`
   (`ledger-vNN`), and never wipe or break data saved on his phone (new fields additive only).
   Commit message = the version, e.g. `v67`; add the change notes to the top of
   `_source/HISTORY.md` in the same commit (update `LEDGER_handover.md` only if the current state changed).
6. **Keep this file current** whenever the rules or how the app works change.
7. **Mockups and demos:** one page only, "Ledger designs" (see below). Update it each time,
   showing the real app (screenshots of the real build), not a drawing.
8. **What Bailey gets back:** a short summary of the changes, plus a picture if something
   visual changed. No zips. No handover docs unless he asks, or the chat is getting too full.
9. **This repo is PUBLIC.** Never commit personal data, keys, backups, bank exports, real
   names, employers, places or money figures. Test data must be made up ("Test Person").
   `node _source/tests/privacytest.js` must say "Safe to push" before every push.

## Editing the app (source split, v69)
- **Edit `_source/src/`, never `index.html` directly.** Parts are listed in order in
  `_source/src/parts.txt` (html/, css/, js/). Then `node _source/build.js` writes `index.html`
  (it refuses if the script has an error).
- **First, every time:** `node _source/build.js --check`. If it says index.html does NOT match
  src/, someone (Muse) edited `index.html` directly: run `python3 _source/split.py index.html
  _source/src`, rename `_source/src/order.txt` to `parts.txt`, and keep those changes.
- Parts added since the split: `js/12b-real-sounds.js` (v70), `js/32b-cloud-backup.js`,
  `js/37b-payday-calendar-pots.js` (v69), `js/37c-pull-refresh.js` (v72: holds `APP_VERSION`,
  which must match `sw.js` or build.js refuses), `js/37d-money-back.js` (v73: money back links,
  the Sunday-to-Sunday check-in window `ciWindow()`), `js/37e-invest-links.js` (v74/v75: Investing
  payments shown in Assets; pick the coin and it becomes a real buy at that day's price),
  `js/37f-ledger2.js` (v76: the Ledger 2 look, laid over the old app; styles at the end of
  `css/04-sheets.css`), `js/37h-polish.js` (v79: $/£ converter, hide-figures eye, Spent card extras),
  `js/37i-sunday-alert.js` (v81: Sunday alert via the shared reminder helper),
  v82: `js/37j-link.js` (linked devices), `js/37k-quick-split.js` (one-line add, splits), `js/37l-plan.js` (Plan, forecast, `lineChart`),
  `js/37m-year-shop.js` (Year, one shop), `js/37o-travel.js` (v83: Travel finder), `js/37p-accountant.js` (v85: the Accountant), `js/37q-sense.js` (v87: what's normal, matching), `js/37r-live.js` (v88: Apple Pay taps), `js/37s-trips.js` (v88: trips), `js/37n-computer.js` (computer layout, table, Ctrl+K), styles in `css/06-ledger3.css`, `js/37g-safety.js` (v77: spare copies, error log, Health check, sync
  extras). The self-check that repairs damaged saves sits at the top of `js/10-start.js`.

## Running the tests
- Layout the browser tests expect (outside the repo): `app/` = this build, `app-previous/` =
  the live build before your change, `shots/`, and a copy of `_source/tests/` as `tests/`.
  Run each from `tests/`: `NODE_PATH=$(npm root -g) CHROME=/usr/bin/google-chrome node functest.js`
  (and soundtest, citest, montest, memotest, settingstest, frtest, movetest). functest checks
  saved data is identical before/after the update.
- `synctest.js` runs from inside the repo (it loads the repo's `index.html`).
- `privacytest.js` runs from anywhere.
- Also `compacttest.js` (v68) and `featuretest.js` (v69) in the same layout. `cloudtest.js` runs
  from inside the repo like synctest.
- `pulltest.js` (v72), `moneybacktest.js` (v73), `investlinktest.js` (v74) and `ledger2test.js` (v76) and `safetytest.js` (v77) and `v79test.js` (v79), `pushtest.js` (v81), `v82test.js`, `traveltest.js` (v83), `accountanttest.js` (v85), `gifttest.js` (v86), `sensetest.js` (v87), `livetest.js` and `tripstest.js` (v88) and `linktest.js` (v82: two devices, about 2 minutes) in the browser layout.
- **Any change to sync, saving or a synced list must pass `linktest.js`.** Check visible changes at 390, 1000 and 1440 wide.
- v77 baseline: 337 browser checks (incl. 29 safety) + 39 sync + 20 cloud backup + 8 privacy, all passing.
  cloudtest's same-day reload check can flake (file:// storage across reloads): rerun before worrying.

## Keep Muse in step (APPS project rule: every change is expressed in the sync repo)
- In the app it is just called **Sync** (Bailey, Dec 2026): general syncing and cloud backup.
  Never write "Muse" in anything the app shows.
- **Every change to the app must show up in the private `LEDGER-sync` repo so Muse connects
  fully.** Data the app keeps goes in `ledger-sync.json` (sync code in `js/10-start.js`, merge
  by id, tests in synctest.js). What changed and how it works goes in `MUSE.md`'s "What's
  changed in Ledger" list, one line per version, same push. Phone-only on purpose (say so in
  MUSE.md): the token, look/sound switches, caches, undo steps. (Settings sync since v82.)
- Muse reads `MUSE.md` in the private `LEDGER-sync` repo (what the file holds, how Ledger
  counts money, how to edit it, and how Muse should mark its own app changes).
- Any change to the synced data (a new field, category, account type or investment entry kind)
  or to how money is counted (spending, income, You keep, net position) must update
  `LEDGER-sync/MUSE.md` in the same go, plus `_source/SYNC.md` and `synctest.js` if the file
  format changed. Every release, set MUSE.md's "Matches Ledger" line to the new version.
- Only ever touch `MUSE.md` there: `ledger-sync.json` belongs to the phone and Muse.

## Gaps to know about (Nov 2026)
- **Live version is v88** (pull down to refresh). The handover covers everything up to v88 (v65 was the move to GitHub Pages; v66 added Sync with Muse, see `_source/SYNC.md`).
- The handover's old "non-negotiable rules" mention zips and Netlify. The setup above replaces them.
- History was rewritten on 23 Nov 2026 (Bailey's OK) to remove his name, employer and town from
  old commits. Commit ids before that date changed.
- "Sound board 2" mentioned below was deleted in the Nov 2026 clean-up.

## Mockups and demos: one page per app
- All design ideas, mockups and demos for Ledger go on ONE artifact titled "Ledger designs".
  Update that same page every time (republish to its link). Never make a new one.
- Its link: https://claude.ai/artifact/A7Y1QSjHBbTxBFJz5HKJtv (slug 49cbd1bc-8fca-45cc-85d1-c063e3183e37).
  Published from files: `index.html` + `img/*.jpg` (real screenshots of the build, made-up test data).
- On it now: Ledger v88 on the computer and phone, and the 8 sounds (v70).
- Old ideas get replaced on the page, not kept. Decisions go in the handover instead.

@_source/LEDGER_handover.md

## How money is treated (v79, Bailey's rules)
- **Trading balance is not counted in net worth** anywhere (he counts it as spent money).
- **A balance check's typed figure becomes the balance** (account screen too). Bank: a dated correction (`accts[].adj`),
  not a transaction. Cash account short: a "Cash spent" transaction (spending). Cash over: correction.
