# Where things live in _source/src (read only when you need to find something)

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
