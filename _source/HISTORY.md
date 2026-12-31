# Ledger: full history (read only when needed)

Current state and rules live in `LEDGER_handover.md`.

Attach `ledger_v55.zip` (the app) and `ledger_tests.zip` (the test suite).

## v89 (31 Dec 2026): iPhone widgets
- `#checkin` `#add` `#plan` also work while the app is already open.
- After a sync the app writes `ledger-widget.json` in LEDGER-sync (read-only summary for the widgets).

## v78 — import fix
- Wise uses one id for a card payment's pump hold, its partial refund and the final charge.
- v73–v77 treated a second row with the same id as a copy and skipped it, so some holds were lost on import.
- Now a copy means same id + direction + amount (`bankKey` in 23-csv-import). Health check and Money back use the same rule.
- Re-importing a Wise file over the same days adds only the missing rows.

## What Ledger is
My own money tracker. It mirrors where my money is and where it goes. It never
holds money or makes payments. Single-file PWA (index.html + sw.js + manifest +
icons), deployed by dropping the zip into Netlify, run from my iPhone home screen.
All data lives in the phone's localStorage under `ledger:*` keys.

Current version: **v55** (service worker cache `ledger-v55`). About 9,300 lines.
I use it on **Sundays** for the weekly check-in.

## Non-negotiable rules
1. Never wipe or break saved data. Every update must read whatever is on my phone.
   New fields are additive only.
2. Plain, simple language. Short answers. Number every list of options in one
   running sequence so I can reply "do 1, 3". Add dot-point summaries.
3. (Replaced: Claude pushes straight to GitHub. See CLAUDE.md.)
4. Show a demo (screenshots) with every big change.
5. Test before shipping. Run the test suite.
6. Never paste API keys in chat.

## What's built (decisions already made)
- Look: matches COACH. Page #0a0b0e, cards #121419, raised #1a1d23, hairline
  #1f232a, Manrope text, Sora numbers, 24px cards, gold accent #d9b44a.
- Top tabs Ledger / Spending / Assets. Gear opens Settings. Fixed Add + Import bar.
  Backup pill top-left (green Safe / amber when due).
- Loading screen on open (LEDGER, gold line, "Every pound, accounted for").
- Home: net position card, swipeable Freedom card (bars view and gauges view;
  "You keep" % and runway months against targets I pick: keep 20/30/40/50%,
  runway 3/6/9/12 months), Sunday check-in card, needs-sorting alert, due soon,
  accounts, recent (grouped by day, category dots), history.
- Sunday check-in: one guided flow. Import → sort new shops → asset values →
  balance check → backup → Week closed summary. Skip on every step, X keeps my place.
- Sort list: tap a category chip and the row disappears. Remembers the shop as a
  rule. Undo toast. Other / Other money in / Transfers require a note.
- Sounds (synthesised in code): arcade coin (net worth up), big book closing
  (check-in done), typewriter (import), pencil tick (spending), safe dial (backup),
  soft two-note drop (over budget), wood click (taps), coins + chime (each £10k).
- Settings: six tappable groups (Every week, Set up, Currency, Sound and feel,
  Your data, Fix things). No undo row, no rate buttons. Second currency rate
  refreshes itself daily.
- Backup: share sheet → Save to Files → same iCloud folder → Replace. Only counts
  once actually saved.
- Wise CSV import: columns and currency conversion automatic.

## Parked: do NOT build unless I ask
- Excluding the Transfers category from "You keep" income
- Treating Hyperliquid as an asset (deposits vs trading P&L)
- Investment History (Coinbase, "I sold this" button)
- Selling the apps (they are personal-use only)

## Brief: how to make Ledger better, aesthetically and operationally
Look at the app yourself first (run it with the test data), then propose a
numbered list. Ideas to weigh, not orders:

Aesthetic
1. Home is long. Consider what earns a place above the fold on a Sunday vs a
   weekday, and what could fold away.
2. Two icon systems are mixed (an icon font and inline SVGs). Unify on one.
3. Motion: count-up on big figures, consistent sheet/step transitions, the
   Freedom bars animating in. Keep it subtle and respect reduced-motion.
4. Spending tab: a clear this-month vs last-month comparison.
5. The app icon and splash still predate the new look.
6. The sounds are code-made. Real recorded, free-to-use samples (e.g. Kenney CC0
   packs) would sound far better if they can be embedded small.

Operational
7. The single 9,300-line file is hard to change safely. Consider a source split
   with a build step that still outputs one index.html.
8. A schema version and a small migration step on load, so future data changes
   are explicit and tested.
9. Check a backup file is valid before restoring it, and show what's inside first.
10. Performance at scale: render() redraws everything on every change. Measure
    with a few thousand transactions before optimising.
11. Keep the test suite growing with every change, and run it before every build.


---

## v56 update (latest)

Current version is **v56**. Everything above still holds; this is what changed.

- **Source is split.** `ledger_source_v56.zip` holds `src/` (42 parts), `build.js` (glues them into one `index.html`, refuses to build if the script has an error) and `tests/run-all.sh` (173 checks). Still ships as one file. See its README.
- **Data version.** `ledger:schema` = 1. A small step runs once on load and on restore; it only adds or repairs (wrong-shaped lists, text amounts, rows with no date are left out). Untouched originals are kept in `ledger:premigrate` before any rewrite. Data from a newer build is left alone.
- **Restore preview.** Picking a backup shows what is in the file next to what is on the phone, warns if it is older, blocks files from a newer build. Undo is on the toast.
- **Speed.** With ~4,500 transactions at 4x slower CPU: Home 354 to ~80ms, Assets 1,132 to ~25ms. Balances are worked out once per redraw (`memo`), never kept between redraws.
- **Home folds.** Order: hero, check-in, sorting alert, Freedom, Due soon, Accounts, Recent (5), History (folded, 6 months then "older"). Fold state is in `ledger:homefold` (a phone preference, not in backups).
- **One icon set.** Icon font removed; `tools/make-icons.js` generates `src/css/02-icons.css`.
- **Motion.** Figures count, bars fill once, views fade. Off with Reduce Motion.
- **Spending.** "This month vs last" card, both to the same day, plus biggest category changes.
- **App icon** redrawn (`tools/make-icon.js`). iPhone only shows it after removing and re-adding to the Home Screen.
- **Sounds: unchanged.** Real recordings are still unreachable from the workspace. Sound board 2 offers 45 CC0 designed sounds (UI SFX pack) numbered 21 to 65 to pick from.
- Still parked: 35, 36, 37.


---

## v57 update (latest)

- **Investments:** Crypto and Stocks on the Assets tab. Each has its own page: worth now, all-time result, a value chart (3M/1Y/All, your investment value only), put in, taken out, profit from sales, not yet sold, rewards (dividends for stocks), fees, holdings, by year, past coins. Each coin has its own page with the same plus "I bought more" / "I sold some" and its full history (staking grouped by month).
- **Coinbase:** drop the transaction history CSV into Import (main button, the Crypto page, or the Sunday check-in). Only new entries are added. Converted to pounds at each day's rate; if offline, a stand-in rate is used and corrected later.
- **Prices:** live price from Coinbase's public price feed; daily history from Coinbase's public daily prices, fetched once and kept in `ledger:invpx`. Not testable from the build workspace (no internet) — falls back to prices from your own trades.
- **Net worth and Holdings** now include investments. A hand-logged asset that is really crypto/stocks can be marked "In Crypto"/"In Stocks" in its sheet so it is not counted twice (kept, not deleted).
- **Sunday check-in:** step 3 is now "Update your investments" with the Coinbase import.
- **Backups** carry investments; older backups without them leave what is on the phone alone. Undo covers them too.
- **Stocks:** waiting for Bailey's Pearler history file to build its importer.
- Still parked: excluding Transfers from "You keep", Hyperliquid as an asset.


---

## v58 update (latest)

- **Investment categories are yours:** add (Assets → Investments → Add), rename, change type (Crypto / Shares and funds / Something else) or delete (with Undo). Stored in `invest.cats`; Crypto and Stocks are the defaults.
- **Every category page:** Import file and Add by hand; Edit top right. Every holding: I bought more, I sold some, Update value (non-crypto), Rename. Every history line: tap to edit or delete.
- **Any broker file** (for Pearler etc.): columns matched by name, changeable, currency picked (AUD guessed for Australian brokers), preview before adding, duplicates skipped. Original currency amounts kept on each entry.
- **Edit links where things are shown:** Home → Accounts "Edit", Spending → By category "Edit", spending categories can be renamed and recoloured.
- **Holdings total** now lists what it is made of (each category + logged by hand).
- **Sunday check-in:** a card per investment category (import + value boxes for holdings without live prices).
- Older Coinbase file layouts (single-row converts, "Spot Price" headers) are read too.
- Saves can no longer be lost to a full phone: the price cache is dropped first, then old undo steps.
- Open question: Bailey saw SOL and ETH missing on his phone. His file shows all three here (online, offline, after reopening, and in the older layout) — waiting on his backup or a screenshot to find the cause.


---

## v59 update (latest)

- **No second list:** hand-logged assets move into investment categories with one tap ("Put these in your categories"). Guesses the category and code (BTC/ETH/SOL → Crypto, others → Stocks), all changeable. If the holding already exists (from a file), the hand value becomes today's value; otherwise it becomes a new holding tracked by value (`invest.byValue`), carrying its full history. Old asset records are kept, marked `movedTo`, never counted. Undo straight after.
- **Edit what you hold** on every holding: how many and what it is worth. Writes an "Amount corrected" entry (at average cost, so no fake profit) and/or a "Value update" entry, both editable in history. Saving unchanged writes nothing.
- **Sunday step "Check everything you own":** every holding in every category, with how many and worth now; only changes are saved.
- **Add an asset** now asks which category.
- Bailey re-added SOL and ETH by hand on his phone (13 Nov) — moving them in uses his hand values.

---

## v60 update

- **Pearler file read properly.** Bailey's Pearler export ("ongoing transaction statement") is a cash statement: Action / Description / Value / Currency / Date ("21st November 2025, 08:06 p.m.") / Running Balance / Is Pending. No share codes or amounts. Ledger now recognises any such statement and adds deposits as money in and withdrawals as money out (kinds `deposit`/`withdraw` inside the category; never a holding). Transfers between his own cash accounts, the A$6.50 moves and rewards are left out (rewards are already inside the withdrawals).
- Per-share history would need Pearler's trade/order history (US cash account), if Pearler offers it.

## v61–v64 updates

- **v61 Pearler cash statement fixed.** "Transfer to AU Cash" with a plus amount (auto-invest
  from the bank) = money in. A small "Transfer to AU Cash" out (A$6.50) = brokerage fee, kind
  `cfee`. Reward rows = kind `creward`. "from US Cash" = his own sale money moving across:
  left out. Fees and rewards are shown but never added to put in / taken out. A category with
  no holdings shows a "Result" tile (taken out − put in) instead of "Profit from sales".
  Importing again only adds what's missing. `CASH_KINDS` = deposit, withdraw, cfee, creward:
  never a holding.
- **v62 bug sweep.** Restore now keeps investment categories, renamed holdings, value-tracked
  holdings and last-import dates (it used to drop them). An older backup without categories
  keeps the phone's. Any entry whose category is missing gets one, so no money drops out
  of totals. "Fix an import's currency" sheet no longer crashes. "under More" wording fixed.
  Unsorted spending is always called "Needs a category". Car/house/pension assets are guessed
  into a "Something else" category, not Stocks.
- **v63.** The Assets net worth card says it includes trading capital and that Home leaves it
  out. A Refunds-category money-in that can't be paired with a purchase comes off spending
  ("Refunds back" line on Spending), not income. Week closed and the Last week recap use
  `periodTotals` like every month figure.
- **v64 Investing category** (id `invested`, kind `transfer`, gold). Money moved to or from
  investments: not spending, not income, balance unchanged. Shown on Spending as "£X moved to
  investments". Added to existing phones automatically. Broker names (Coinbase, Pearler,
  Binance, etc.) suggest it first when sorting. Kept out of "biggest spends".
- **Source split and tests (v63/v64).** These were rebuilt in the Ledger chat but are not in
  this repo, because the test fixture is Bailey's real Pearler file and this repo is public.

## v66 update (latest)

- **Sync with Muse.** Ledger now syncs the same way Jot does (v35): one file,
  `ledger-sync.json`, in a private repo Bailey creates himself
  (`baileywalsh-maker/LEDGER-sync`, created Nov 2026; setup steps in
  `_source/SYNC.md`). Off by default; switch it on in Settings → Your data →
  Sync with Muse, paste a fine-grained token (Contents read/write on that
  repo only). The token lives only in `ledger:sync-token` on the phone, never
  in code or backups. Full spec, file format and Muse's instructions:
  `_source/SYNC.md`.
- **What syncs:** transactions, budgets, categories, sort rules, accounts,
  hand-logged assets, subscriptions/bills, investments (trades, investment
  categories, tracked-by-value flags) and the remembered CSV column mapping.
  **Never syncs:** the live price caches (`ledger:invpx`, `invest.prices`),
  settings, the undo stack, the pre-migration copy, the backup marker, and
  COACH's half of the shared backup. Ledger holds no bank credentials at all.
- **How it merges:** three-way by id against a snapshot in `ledger:sync`,
  same rules as Jot. Transactions and investment trades changed on both sides
  keep the newer `upd` — `upd` is stamped in `save()` whenever sync is on,
  and only then, so sync-off phones pay nothing and change nothing. Anything
  else changed on both sides keeps the phone's copy. Every clash is listed
  in Settings. The sync section sits right after `save()` on purpose: save()
  calls it during load, so it must already exist by then — do not move it
  further down the file.
- **Tests:** `_source/tests/synctest.js`, 34 checks against a pretend GitHub
  (fake `api.github.com`): off by default, Muse transaction pulled on open,
  phone transaction pushed, delete propagates, merge rules, both-ways
  conflict keeps newer + is reported, budgets merge, bad token fails cleanly,
  token never in backup or in the synced file, price cache never syncs,
  `upd` stamping. Run: `NODE_PATH=<path to playwright> node _source/tests/synctest.js`.
  Regression run for this version: `functest.js`, `citest.js`,
  `settingstest.js` — all passed, no errors, stored data identical to v65
  after opening.
- **Live (20 Nov 2026).** The private repo exists (`LEDGER-sync`) and Bailey's phone
  syncs to it (phone writes seen in its history). Muse's guide is `MUSE.md` in that
  repo. Still to prove: Muse writing a test entry that then appears in Ledger.

## v67

- **Privacy clean-up for the public repo.** Removed his employer's name from the app's
  built-in sorting hints. His own saved sort rule still files those payments as income,
  so nothing changes on his phone. Test data now uses made-up names and places.
- **New `privacytest.js`** (8 checks): no tokens, backups, data files, real names, or real
  people in test CSVs. Must pass before every push.
- CLAUDE.md now holds Bailey's nine setup rules (same as Jot).

## v68 compact look (Bailey picked "B", 21 Nov 2026)

- Home about 30% shorter, Spending about 45% shorter. **Nothing removed**: each trimmed part
  opens when its card or title is tapped (small arrow on the title), closes again, and is
  remembered (`ledger:homefold` keys xHero, xFree, xDue, xCmp, xNw; body classes x-hero etc.;
  travels with backups as a look setting, like sound).
- Net position: figure + In/Out tiles; tap for the breakdown line and the in-vs-out bar.
- Sunday check-in and sorting sit side by side ("27 to sort") when both are showing, and
  full width when only one is (CSS `:has`, iOS 15.4+).
- Freedom: both views kept (swipe), smaller gauges; tap the title for the verdict line and key.
- Due soon: bills only; a button under them ("1 thing to check · Monthly total and more",
  gold when there's a notice) opens notices and the monthly total.
- Recent: 3 rows (`RECENT_SHOWN`). Spending: the month comparison shows its one-line summary;
  tap it for the bars and Biggest changes. Transactions show 8 first (`TXN_FIRST`), then
  "Show N more". Assets: investment cards two per row; "Where this is heading" opens the outlook.
- All styles are in one `<style id="compact">` block before `</head>`.
- Tests: new `compacttest.js` (19 checks). Full run: 183 browser checks + 34 sync + 8 privacy.

## v69 (23 Nov 2026)

- **Daily cloud backup** (`js/32b-cloud-backup.js`). First open each day, when sync is on, the
  same file as "Back up" is saved to `backups/ledger-backup.json` in the private LEDGER-sync
  repo (compact JSON). Git history keeps every day. Counts as backed up only once GitHub
  confirms (sets `ledger:lastbackupday`, `settings.lastBackup`, `ledger:cloudday`). Settings →
  Your data → Cloud backup lists one row per day (commits API) and opens the usual restore
  preview (`openRestoreText`). Uses the sync token; never in the file.
- **Payday countdown** (Home, under net position). From Income-category pay seen 3+ times in
  120 days on a steady rhythm (7/14/28 days or monthly). Current + cash accounts, minus bills
  due before payday, over the days left. Tap for details. Hidden if there's no steady pay.
- **Spending calendar** ("Day by day" on Spending). Days shaded by spending (same rules as
  every total). Tap a day to filter transactions to it (`dayFilter`); month change clears it.
  Tap the title to fold it.
- **Savings pots** ("Saving for" on Home once one exists; add in Settings → Set up). Name,
  target, optional date, either an account (its balance) or an amount you enter.
  `ledger:pots`, in backups and undo. **Not synced with Muse yet.**
- Less fine print: long notes in Sync, Sort, Currency, Bills, Balance check and investments cut.
- Source split back in the repo (`_source/src`, `build.js`, `split.py`). History cleaned.
- Tests: `featuretest.js` (24), `cloudtest.js` (20); privacytest rule repaired after the
  history rewrite; synctest's fake GitHub now tells the backup file apart.

## v70 real sounds (Bailey's picks, 23 Nov 2026)

- Picked from the sound board: 1, 7, 11, 16, 23, 27, 32, 38. In `js/12b-real-sounds.js` as
  base64 mp3 (35 KB total): net worth up `arcade` = handle_coins; check-in done `book` =
  book_place_1; import `typewriter` = book_flip_1; spending `pencil` = tick_001; backup `safe` =
  toggle_002; over budget `lownote` = error_006; every tap `wood` = click_003 (quieter, 0.45);
  £10k milestone = confirmation_004. Kenney CC0 (Interface Sounds, RPG Audio).
- Decoded once after the first tap; until ready, or if one can't play, the old code-made sound
  plays, so no moment is silent. Settings switches unchanged.
- Calendar: the picked day now has a clear outline.
- Tests: featuretest.js +5 sound checks (29). Full run: 178 browser + 34 sync + 20 cloud + 8 privacy.
- Packs on GitHub if more are ever wanted: Calinou/kenney-interface-sounds, Calinou/kenney-ui-audio,
  Boyquotes/kenney-rpg-audio-for-godot, Boyquotes/kenney-impact-sounds-for-godot.

## v71 (24 Nov 2026): everything reaches Muse

- New APPS project rule: every change to an app is expressed in its sync repo. Savings pots
  were the one gap: now in `ledger-sync.json` (`pots`), merged by id; a file without `pots`
  never deletes them. `window.syncSetPots` hands merged pots to the pots code.
- MUSE.md gained "What's changed in Ledger" (one line per version since v61) and how to edit
  pots. Phone-only on purpose: token, settings, look/sound switches, caches, undo.
- Tests: synctest.js 39 (+5 pots). Full: 178 browser + 39 sync + 20 cloud + 8 privacy.

## v72 (24 Nov 2026): pull down to refresh

- Pull down from the top of any tab (`js/37c-pull-refresh.js`). Ignored when scrolled down, a
  sheet or the check-in is open, or the swipe is sideways. Damped 0.5x, triggers at 70px.
- It fetches `sw.js` fresh and compares with `APP_VERSION`. Newer: updates the service worker
  and reloads (loading screen shows; data stays in localStorage). Reloads at most once per
  version per session (`sessionStorage` 'ledger-ptr-tried'), so a missed APP_VERSION bump can't loop.
- Same version: Sync with Muse (if on), crypto prices, currency rate, redraw, toast
  ("Up to date · synced" / "· N new from Muse"). Offline: says it's showing what's on the phone.
- No data change. Tests: `pulltest.js` (16). Full: 194 browser + 39 sync + 20 cloud + 8 privacy.

## v73 (6 Dec 2026): money back, Sunday to Sunday, accuracy

- **Money back** (`js/37d-money-back.js`). A money in can be linked to the purchase it pays
  back: `backFor` (purchase id) on the money in; `backNo: true` = "not money back", stop asking.
  The purchase counts only what it cost you; the linked part is never income; anything above the
  purchase's cost is ordinary money in. Several money-ins can pay back one purchase. Links come
  first, then the automatic refund match. Deleting a purchase clears links to it. Category is left
  alone when linking, so unlinking is clean. Plain fields on the transaction: they sync and back up.
- Where: the transaction sheet (panel under the note: "Money back for a purchase?" with a best
  guess, or "Pays back ..."; purchases show "Money back · You paid £X"), a picker sheet
  (`#mb-backdrop`, most likely first with reasons: Same amount / Exactly half / Matches "word" /
  Same day, plus search), list rows ("you paid £X" under a purchase, "Pays back X" on the money in)
  and a new check-in step **"Money back?"** after sorting.
- **Money maths** (`13-periods`): `pairing()` runs once over every transaction (cached until the
  next save via `window.__ledgerRev`), so refunds pair across week and month edges and come off
  the purchase on the day it was bought. `totalsOf(list)` does any set of rows; `periodTotals`
  uses it. A money in under a spending category (pump refund) is never income: it comes off
  spending. Bank transfers/deposits from people are never auto-matched (only linked by hand).
- **Check-in, Sunday to Sunday.** `ciWindow()` = everything since the last check-in
  (`settings.ciLast = {day, ids}`, ids of the last 14 days at close, phone-only). A purchase made
  late on a Sunday after that Sunday's check-in is caught next time; nothing counts twice. First
  ever: last Sunday to today. Week closed shows the range (Sun → Sun), count, late rows caught,
  money paid back. The Home recap uses the same window.
- **Import overlap.** The import says to download from the last imported day (not the day after:
  that lost late-Sunday spending) to today. Duplicates are found by Wise's own id
  (`TransferWise ID` in `note`); without an id, counted, so two identical coffees in one file both
  import. The "already in, update?" check also respects bank ids.
- Real data check (private, not in repo): weekly totals unchanged; one refund that crossed a
  month edge is now paired (spending and income each a little lower that month, correctly).
- Tests: new `moneybacktest.js` (42). citest now expects 6 steps. compacttest picks a busy month
  early in a month. Full: 236 browser + 39 sync + 20 cloud + 8 privacy.

## v74 (6 Dec 2026): Investing money shows in Assets

- `js/37e-invest-links.js`. Every `dir:out` transaction filed **Investing** (`invested`) goes to an
  investment category: `investCat` if picked, else guessed (Coinbase/Binance/etc → the crypto
  category, Pearler/Vanguard/etc → shares, else the first). Worked out each time, never written to
  `invest`. Three states:
  - **matched**: an entry in Assets is the same money (Coinbase card buy `fromBank` or deposit
    within 4 days; a buy added by hand within 10 days; amount within £2 or 6% for fees/rates).
    Each entry matches once. Counted once, as that entry. `investTrade` (id, or `'none'`) forces it.
  - **checked**: a value/adjust entry in that category on or after the payment day already
    includes it.
  - **waiting**: neither. Counted at what you paid in that category's worth, cost and put in
    (`S.waiting`), and in `invValueAt` from its day, so net worth never drops by money you still
    own. A later Coinbase import turns it into matched by itself.
- Where: Crypto/Stocks page gets **From your bank** (each payment with its state; tap opens it)
  and "Includes £X waiting to be matched" under Worth now. Transaction sheet: "In Assets · Goes
  to Crypto" panel with category chips and Open. List rows: "Investing → Crypto". Spending's
  "moved to investments" note says it's shown in Assets.
- Real data check (private): two November payments matched hand-added buys, one was covered by
  that day's holdings check, two December payments were missing from Assets and now wait there.
- Tests: new `investlinktest.js` (21). Full: 257 browser + 39 sync + 20 cloud + 8 privacy.

## v75 (6 Dec 2026): an Investing payment becomes a real buy

- Bailey: "if it's a buy I select the asset and it adds an 'I bought more' and checks the
  Coinbase price at the time". In the payment's "In Assets" panel: category chips, then coin
  chips (what you hold + BTC/ETH/SOL, plus Other). Picking one fetches that day's Coinbase price
  (`coinPriceOn`: `SYM-GBP` daily candle, (low+high+close)/3; else Ledger's USD history × rate;
  else today's price flagged `priceGuess`, fixed by `fixBankBuyPrices` when online). Amount =
  paid ÷ price, editable (check against the Coinbase app). "Add as I bought more" writes a real
  trade: `src:'bank'`, `bankTxn` (payment id), `ext:'bank:<id>'`, kind `buy`, `gbp` = what was
  paid, `price` = gbp/qty, `dayPrice`, `fromBank:true`. The payment gets `investTrade`. Average
  buy price, holdings and charts all use it like any buy.
- Never doubled: a buy made from one payment can't match another; deleting or re-filing the
  payment removes it (`ibForget`); "Change" removes it and asks again; a Coinbase import replaces
  it with the exact buy when coin, date (±4 days) and money (±£2 or 6%) agree (`absorbBankBuys`,
  toast says how many were swapped) and the payment points at the exact one.
- Assets: "From your bank" rows say "Tap to pick what you bought"; category cards show
  "N from your bank to sort". Shares categories ask for the amount (no price feed).
- Tests: investlinktest.js now 31. Full: 267 browser + 39 sync + 20 cloud + 8 privacy.

## v76 (12 Dec 2026): Ledger 2, the look and feel (Bailey: "get it all done", items 1-15)

- `js/37f-ledger2.js` + the "Ledger 2" block at the end of `css/04-sheets.css`. Laid over the
  existing app: every old id, sheet and figure is still there (hidden where replaced), so data
  and older code paths are untouched. It wraps `renderNow`, `txnRowInner`, `openTxn` and
  `CI_VIEWS.done.html`, and adds its pieces after each redraw (`l2Home/l2Spend/l2Assets`).
- Frame: big title per tab (date + "Your money", "Spending" + month, "Assets" + "Net worth")
  that folds into a frosted header on scroll (`body.l2-scrolled`); floating tab bar `#l2-tabs`
  (Home, Spending, gold + = `#fab`, Assets, Import = `#act-import`). Old `.tabs` and `#actbar`
  hidden. Settings stays on the gear.
- Home: 60-day net position line (Home's figure, trading left out) and "this month" change;
  Kept beside In/Out; This week Sun→Sat (green nothing, gold normal, coral heavy against the
  month's daily average; tap a day = Spending filtered to it); one **Up next** card (check-in
  steps + Start/Carry on, chips for "N to sort", "Close off <month>", "A bill to check")
  replacing the check-in chip and sort alert; bills as a swipeable Coming up row (tap = edit);
  letter icons for shops and accounts.
- Spending: ring of where it went (top category % in the middle) on the Spent card; **Pace**:
  cumulative spending this month vs the month before. Assets: goal ring on net worth (replaces
  the old bar), **Where it is** (cash / trading / investments / other, adds up to net worth).
- A transaction opens with its icon, big amount, date and account, and "N times at X this month".
  The check-in ends on **Week wrapped** (spent, biggest day, top category, no-spend days).
- **No pop-ups by themselves**: `maybeWeeklyCheckin`/`maybeMonthlyCheckin` do nothing; both wait
  in Up next. **Press and hold** a transaction row (480ms) for quick categories, with Undo.
- Feel: springy presses, iOS-curve sheets, views rise in; all off with Reduce Motion.
- Tests: new `ledger2test.js` (23). Old tests now tap the new tab bar and Up next; citest/montest
  check that nothing pops up. Full: 308 browser + 39 sync + 20 cloud + 8 privacy.

## v77 (12 Dec 2026): bulletproof behind the scenes (items 16-21) and plain "Sync"

- **Self-check before anything loads** (`10-start.js`, `ledgerSelfCheck`): every core key
  (`LEDGER_CORE`) must parse and be the right shape. A damaged one is kept aside in
  `ledger:damaged:<key>` (never deleted) and put back from `ledger:lastgood` / `ledger:lastgood2`;
  `window.__ledgerHealed` / `__ledgerLost` drive a banner and the Health check.
- **Spare copies** (`js/37g-safety.js`, `ledgerKeepGood`): 4s after opening, once a day, a copy of
  every core key; yesterday's becomes `lastgood2`. Never replaces a copy with one that lost more
  than half the transactions. They're the first thing dropped if the phone is full.
- **Saves checked**: `save()` reads the value back; on failure the spare copies make room first,
  then a banner (`window.ledgerSaveFailed`) with Back up / Health check instead of an alert.
- **Error catcher**: window errors, failed promises and any screen that fails to draw are logged
  to `ledger:errlog` (last 30); the app carries on and says so once.
- **Health check** (Settings → Fix things, first row; `openHealth`): saved data, spare copy, rows
  with a date/amount/direction, nothing counted twice (bank id), every row has an account, links
  point somewhere real, balances are real numbers, investing payments placed, sync, backup,
  errors this week, room to save. One-tap fixes (with Undo) for duplicates, broken links, sync.
- **Sync** (Bailey: "just syncing", Muse is one user of it): every "Sync with Muse" is now "Sync".
  Your settings travel too (`prefs` in the file: goal `freedom`, `freedomTargets`, `currency`,
  `secondary`; newer `upd` wins). Quiet retries (15s, 1m, 5m, 15m) and on coming back online.
  A push that would drop more than half the transactions the last sync had is stopped
  (`code:'shrink'`). After each good sync, small read-only copies are written beside the main file:
  `ledger/summary.json` (accounts with balances, net worth, last 3 months, bills, pots, health,
  recent errors) and `ledger/txns-YYYY-MM.json`; only changed ones are written (`ledger:sync-mirror`).
- Cloud backup: an upload under way is marked (`ledger:cloud-inflight`), so reopening mid-upload
  doesn't start a second one.
- Speed with 10,000 transactions (headless): Home first draw ~0.6s, redraws ~30ms, Spending and
  Assets ~25ms.
- Tests: new `safetytest.js` (29). cloudtest seeds with a localStorage flag; its "same day" reload
  check still flakes sometimes on file:// storage (it did on v72 too): rerun before worrying.
  Full: 337 browser + 39 sync + 20 cloud + 8 privacy.

## v79: accuracy and polish

- **Trading left out of net worth** (`netWorthAt`): Assets, Where it is, the history line, the goal
  ring and summary.json. The account still shows its own balance.
- **Balance check saves your figure** (`balanceMeans`/`applyBalance` in 24-balance-check): bank =
  dated correction; cash short = "Cash spent" spending; "Don't change it" skips. Undo in More.
- **$ / £ converter** (top bar): Coinbase public rate, daily bank rate as fallback, cached in
  `ledger:fxusd`. Switch for "$ under every figure" uses the existing second-currency setting.
- **Hide figures** (eye, top bar): blurs money on Home, Spending, Assets and the check-in.
  Phone-only (`ledger:hidefig`).
- Spent card: per day and no-spend days. Week strip shows the last 7 days on a Sunday. Fixed: bill
  cards flush to the edge, box-inside-box rows, squashed investment cards, unsorted row icons.
- Tests: new `v79test.js` (23).

## v88 (27 Dec 2026): trips and live payments

- **Trips** (`js/37s-trips.js`, on Plan): name, optional dates, and the payments that belong to it. Cost is net of money that came back. With dates, spending on those
  days joins the trip by itself and those days leave `everyday()` (both the money and the day count). `settings.trips` [{id, name, start, end}], `txn.trip`. "South America" also finds "SA".
- **Live payments** (`js/37r-live.js`, Settings, Data; off until switched on): an Apple Shortcuts automation on Apple Pay taps writes `taps/<stamp>.json` to the
  sync repo; an open device adds it (`txn.live`, id `tap-<stamp>`), syncs, then deletes the file. Foreign taps convert at Coinbase's public rate.
  `tapSettle()` runs before an import's duplicate checks: the statement row takes over the tap, keeping id, category, note, split, trip and links.
  Taps the statement passes by for more than 6 days show in "matches to check". `everyday()` ignores live rows when working out how far the data goes.
- Fixed: every sheet could slide sideways on a phone (the drag handle's touch area was wider than the screen).
- Checked, not built: Enable Banking has no UK banks (26 Dec 2026). Wise personal tokens can't read statements in the UK. Coinbase's signed API from a browser is unproven.
- Tests: new `livetest.js`, `tripstest.js`.

## v87 (27 Dec 2026): Sense (what is normal, and matching)

- New `js/37q-sense.js`: every payment out gets one kind: everyday, bill, trip, one-off or moved. One figure for "normal" now feeds the forecast,
  the Accountant, the safety net, Freedom's runway, the week strip, and the "a day" figures on Spending and Year. Before, trips were in the forecast's daily
  figure and in the runway, and each page worked it out its own way. Totals still count every pound.
- `everyday()`: last 8 weeks up to the last imported payment. A normal month = everyday x 30.4 + bills. One-off = 6x his usual payment (between 75 and 200)
  and fewer than two similar ones at that place within 120 days. `txn.sense` ('day' | 'once') is his own choice and always wins.
- Bills match by squashed name with an amount range (`billMatch`), so a bill noted as "Trading view" finds "TradingView". They were counted twice before: as a bill and as daily spending.
- Refunds sharing the bank's reference with the charge pair first (fuel pump holds). "About half" (within 2%) counts as a clue for money back.
- New category **My own accounts** (id `own`, transfer): never income or spending. Nothing is moved there without his tick.
- "Matches to check" on Home and the Accountant: money back, own money, trips. Unticked ones go in `settings.senseSkip` (synced).
- The forecast uses the average of the last six pays when there are six, not the median of all of them.
- Tests: new `sensetest.js`.

## v86 (27 Dec 2026): Gifts

- New money-in category **Gifts** (id `gift`), right after Income. Added once to existing devices; a money-in category already called Gift(s) is kept instead.
- Counts as money in (and in You keep), but never as pay (payday countdown, employers, tax figures use `income` only).
- Never matched to a purchase as a refund, never asked about as money back. Filing one is a one-off: only that payment, no rule for the sender.
- Suggested first when a money in mentions gift, birthday, bday, Christmas or xmas. Never filed by itself.
- Tests: new `gifttest.js`.

## v85 (26 Dec 2026): the Accountant

- New page `view-advisor` (`js/37p-accountant.js`): sidebar on the computer (key 5), a card under Up next on the phone's Home, and Ctrl+K passes
  questions to it. Rules on the device, no AI and nothing sent (Bailey doesn't want paid AI in his apps).
- `acFacts()`: the Freedom card's months. "Normal month" = spending less travel and single non-essential payments over max(£200, 20% of a month).
  `acSteps()`: cover what's coming, 1 month, debt, 3 months, pots, long term. `acHeadline()`: the one next move. `acMoves()`: ranked by £ a year;
  Done hides one for 30 days. `acAsk()`: typed questions matched to `AC_ASK` (afford, windfall, save, cut, job, raise, rent, debt, tax, pension,
  invest, trading money, which-investment), always answered from his figures; unknown questions say so.
- **Line it keeps:** budgeting and general UK rules only. It never says which investment to buy or sell. Carries a "not regulated financial advice" note.
- UK figures live in `UK` with GOV.UK links and stop showing after 5 Apr 2027: re-check them each April and move `until`.
- `settings.advisor` {debt, pension, leaving, done} syncs. "Copy my numbers" copies totals only.
- Tests: new `accountanttest.js` (18).

## v84 (26 Dec 2026): tab logo

- Browser tab icon: `favicon.svg` plus 32 and 64px PNGs, the L and gold line drawn larger so it reads at tab size. Phone icon unchanged.

## v83 (26 Dec 2026): Travel, and a clearer link card

- **Travel** category (id `travel`, spend, beside Transport), added to existing devices unless a "Travel..." one exists. Airlines,
  hotels, booking sites, ferries and car hire sort there. `js/37o-travel.js`: Up next shows "N look like travel" until answered
  (`settings.travelAsked`, synced); the sheet lists past trips found by note or shop, only ticked ones move, only the category changes,
  Undo on the toast. A hotel/airline rule follows; a person's rule never does. Also under Ctrl+K, "Find travel payments".
- **Link card** says why a key failed (not allowed into LEDGER-sync, expired, read-only) with the steps, and waits if a sync is running. It only takes Ledger's own
  key, pasted in: the button that tried another app's key is gone (Bailey: don't tie HQ/TRADER into Ledger).
- **Copy key for another device** in Settings → Your data → Sync.
- Tests: new `traveltest.js` (8), linktest now 23.

## v82 (26 Dec 2026): Ledger 3 — computer layout, linked devices, Plan, Year

- **Linked devices** (`10-start.js`, `37g-safety.js`, `37j-link.js`). Same file (`ledger-sync.json`), now safe for two at once:
  - Sends ~2s after a change (`syncSoon`), looks every 5s while visible with an ETag (`linkPoll`), and at once on focus. One sync at a
    time across tabs (`navigator.locks`); other tabs reload from storage events.
  - A new, empty device takes the synced copy whole (`adopt`): its starter categories and blank settings never win. Card
    `#link-new` on any empty device: paste the key, or press the button to try a key another of his apps already keeps on that
    computer (same web address, so same storage). Keys are only ever sent to api.github.com, only on that press.
  - Both changed the same account / bill / pot / asset / category: merged field by field against `st.base` (short lists kept
    whole beside the snapshot); lists inside (`adj`, history) keep both sides' additions (`syncFields`).
  - Edits made while an upload is under way are kept and sent next. Undo steps get the other device's changes
    (`syncRebaseUndo`), so undo never removes what was done elsewhere. A write only happens when this device has something new.
  - Every setting travels, each with its own time (`PREF_KEYS`, `prefs.at`). Per device: key, sync switch, alerts, sounds, hidden figures, folds.
  - Bills that post themselves have a fixed id (`auto-<bill>-<day>`), so two devices can't post one twice.
  - File gains `prefs.at` and `devices` ({id: {name, at}}); both optional. The small read-only copies are written 45s after the last change.
- **Computer layout** (`37n-computer.js`, `css/06-ledger3.css`): from 1000px wide, `body.pc`. Sidebar; the phone's own cards are placed in two
  columns (`PC_MAIN`, `PC_SIDE`, `pcArrange`) and put back in order when it narrows. Transactions table (`view-txns`: search, >50,
  filters, sort, shift-pick, file or delete many). Ctrl+K (`openPal`) finds pages, shops, categories, actions, and adds from a
  sentence. Keys N, /, 1-6, I, H, Esc. Drop a CSV anywhere. Payments open in a side panel.
- **Plan** (`37l-plan.js`, `view-plan`, replaces Import on the phone's tab bar): 60-day forecast of current + cash accounts (bills on
  their day, regular pay, `usualDay()` = 8-week average without bills), lowest point, Can I afford it, budgets with pace and per-day,
  bills with yearly cost and "last charged", pots. Budget nudges at 80% and the Sunday streak show in Up next. Optional bill alerts
  the evening before (`ledger:push:bills`, ids `b-YYYY-MM-DD`; `sw.js` opens Plan).
- **Year** (`37m-year-shop.js`, `view-year`; phone: Spending → Year): in/out/kept, months, money flow, every day, categories by month, top places,
  biggest payments. **Shop** sheet: everything at one place (`openShop`).
- **One-line add** (`37k-quick-split.js`): "12.50 tesco yesterday", "+420 payday fri", "$20 claude", #category, @account. + opens it; Import,
  Bill, Account and Asset sit under it.
- **Split a payment**: each part is a real transaction; first keeps the id and `splitTotal`, others have `splitOf`. `wholeTxns()` puts them back
  together for duplicate checks. Join back in the payment.
- Fixed: "N times this month" on an old payment names its month; green tile behind money-in icons; "Out" arrow on narrow phones.
- Tests: new `linktest.js` (20, two devices against a pretend GitHub) and `v82test.js` (34). wise.csv no longer collides with the seed.

## v81 (20 Dec 2026): Sunday alert

- **Sunday alert** (`js/37i-sunday-alert.js`, Settings → Every week). A phone notification on Sundays when the
  check-in is ready, through the same reminder helper COACH and Jot use (`jot-push` on Cloudflare; address in
  `jot/push.json`). The helper only gets an id + time (`w-YYYY-MM-DD`); the words stay on the phone in the
  `ledger-rem` cache (title "Ledger · Sunday check-in", body with "N to sort" when there are some). Next 8
  Sundays at 9 am / noon / 6 pm (default) / 8 pm. A Sunday already closed (`settings.ciLast.day`) is left out.
  Re-synced on open, on coming back to the app, when the time changes and when a check-in closes. If the helper
  forgets the phone (404) it signs up again by itself. Tapping the alert opens the check-in (`#checkin` or a
  message to the open app). Switch, time and "Send a test alert" in Settings.
- Phone-only keys: `ledger:push:dev`, `ledger:push:on`, `ledger:push:hr`. Not synced, not in backups.
- `sw.js`: push + notificationclick handlers; activate keeps the `ledger-rem` cache.
- Needs Ledger opened from the Home Screen icon (iPhone) and notifications allowed for it.
- Tests: new `pushtest.js` (18). functest/citest "import added" checks fail today on v80 too: the fixture's
  fixed October dates now overlap the seed's rolling dates. Not caused by this change.

## v80: audit fixes

- **Storage.** Undo history kept 10 full copies and could fill the phone. Parts that did not change
  are now stored once (`packUndo` in 29-safety-net), older steps give way past 700k characters
  (at least 3 kept), and an older, bigger history is shrunk on open.
- **Account screen "Update balance"** now follows the balance check rules (`applyBalance`): cash
  short is logged as "Cash spent"; everything else is a dated correction.
- **Hide figures** covers the pop-up sheets too. No-spend days only count from the first transaction.
- Tests: v79test.js now 25.
