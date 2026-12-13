
## v78 — import fix
- Wise uses one id for a card payment's pump hold, its partial refund and the final charge.
- v73–v77 treated a second row with the same id as a copy and skipped it, so some holds were lost on import.
- Now a copy means same id + direction + amount (`bankKey` in 23-csv-import). Health check and Money back use the same rule.
- Re-importing a Wise file over the same days adds only the missing rows.
