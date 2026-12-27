# Ledger: handover (short)

Current state and rules only. **Full version history (v55–now) is in `_source/HISTORY.md`.**
Open it only when you need the detail of an old change (grep for the version, function or key).

Current version: **v88**. Setup, editing the source, tests and sync rules: see `CLAUDE.md`.

## What Ledger is
My own money tracker. It mirrors where my money is and where it goes; it never holds money
or makes payments. Personal use only. Live at https://baileywalsh-maker.github.io/LEDGER/.
I use it mostly on Sundays for the check-in.

## Rules
1. Never wipe or break saved data. New fields are additive only.
2. Plain, short answers. Number lists. Dot-point summaries.
3. Demo big changes on the "Ledger designs" page (real screenshots).
4. Run all tests before pushing; privacytest must say "Safe to push" (repo is public).
5. Never paste API keys in chat.
6. Update this file only when the current state changes; add full change notes to the top of
   `HISTORY.md`.

## Parked (don't build unless I ask)
- Excluding Transfers from "You keep" income.
- Selling the apps.

## How Ledger works now
- **Two layouts, one Ledger (v82):** phone, and a computer layout from 1000px wide (sidebar, two columns, transactions table,
  Ctrl+K). Both show the same data, linked live through the private repo (a few seconds each way).
  Ledger uses only its own key (Copy key on one device, paste on the other). Never read or tie in HQ's or TRADER's keys.
- **Plan** (60-day forecast, can I afford it, budgets, bills, pots), **Year**, one-line add, split payments, shop pages (v82).
- **Accountant (v85):** one next move, moves ranked by £ a year, and a question box, all from his own figures on the device. No paid AI.
  Never picks investments. Its UK figures need re-checking every April (`UK` in `37p-accountant.js`).
- **What's normal (v87):** `37q-sense.js` is the only place that decides everyday / bill / trip / one-off / moved. Anything that says "normal", "a day" or
  "months of spending" must use `everyday()`. Totals count everything. He can overrule any payment on the Accountant page.
- **Trips and live payments (v88):** trips on Plan total what each one costs and keep days away out of "normal". Apple Pay taps can arrive live through
  `taps/` in the sync repo; the statement always wins and takes the tap's place.
- **Look (Ledger 2, v76):** big title per tab, floating tab bar (Home, Spending, +, Plan,
  Assets; Import is under +), Up next card instead of pop-ups, press-and-hold quick categories. Gold accent,
  matches COACH's style. Hide-figures eye and $/£ converter in the top bar.
- **Home:** net position (trading left out), Freedom card (You keep %, runway), payday
  countdown, this week strip, Up next, coming-up bills, accounts, savings pots.
- **Sunday check-in:** Import → sort → money back → investments → check everything you own →
  balance check → backup → Week wrapped. Window = Sunday to Sunday (`ciWindow`).
- **Money maths:** `pairing()` matches refunds to purchases; money-back links (`backFor`);
  Investing category moves money to investments (not spending); trading not in net worth;
  a balance check's figure becomes the balance (bank = dated correction, cash short = spent).
- **Investments:** categories you make (Crypto, Stocks...), Coinbase and broker imports,
  Investing payments matched to buys or added as "I bought more" at that day's price.
- **Safety:** self-check on open, spare copies, error log, Health check, compact undo.
- **Sync** ("Sync" in the app): private repo `LEDGER-sync` (`ledger-sync.json`, MUSE.md,
  daily cloud backup, summary files). Token stays on the phone.
- **Sunday alert (v81):** phone notification on Sundays via the shared reminder helper (same as COACH/Jot); switch and time in Settings → Every week.
- **Sounds:** 8 real CC0 sounds (v70).

## Open
- Nothing outstanding.
