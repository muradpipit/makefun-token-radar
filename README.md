# makefun-token-radar
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muradpipit/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muradpipit/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Launch Radar — every pre-token protocol in the frozen DefiLlama snapshot (2026-11-14), ranked by what its launch would be worth, each with a concrete plan to farm it.

## What it does

`main.ts` (Node 22, standard library only) reads `input/snapshot.json` and writes:

- `board.json` — 198 ranked rows. The whole 40-protocol snapshot watchlist is covered, plus the 158 other eligible pre-token protocols below the $50M floor. A protocol counts as pre-token when the snapshot records no token for it (`gecko_id` and `symbol` both null) — a record, not proof it has none. Wrapped, staked and bridged products of tokens that already trade, and centralised exchanges, are left out: they are not standalone launches.
- `dashboard/data.dat` — the same rows in compact form for the dashboard page.
- `dossier.json` — built with `vendor/makefun-board.ts` (`buildDossier`, text cap 65,536 bytes).

## The value model

No hardcoded list of names — the same formula ranks every protocol:

```
implied = TVL × peer multiple × growth × age × chains
```

- **Peer multiple**: the median market-cap / TVL ratio of protocols in the same category whose token already trades (at least 3 peers, otherwise the global median of 0.214). Lending peers sit near 0.13×, Dexs near 0.34×, RWA near 0.27×.
- **Growth**: 1 + the 7-day TVL change, clamped to −30%…+60%.
- **Age**: 1 + 5% per year the protocol has run with no token recorded, capped at 4 years (+20%).
- **Chains**: 1 + 2% per extra chain, capped at +10%.

Example: Steakhouse Financial, the top row, holds $2.75B TVL at the global peer multiple of 0.214×, giving an implied value near $681M.

## The dashboard

A static page (`dashboard/index.html` + `app.css` + `app.js`, zero network requests) with:

- the ranked board, sortable by implied value, TVL, 7-day growth or age;
- filters for name/slug, category, chain, minimum TVL, and watchlist-only;
- a detail view for every protocol (click any row) showing the value breakdown — peer multiple, base, each factor — plus its 5-step farm plan;
- a peer-benchmark table showing the median mcap / TVL behind every valuation.

## How to run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

Then serve the output folder over local HTTP (the page loads its data file with a relative fetch) and open the dashboard:

```sh
cd out && python3 -m http.server 8901
# open http://127.0.0.1:8901/dashboard/index.html
```

The program is deterministic: two runs write byte-identical files. It only writes inside the output directory.

## Farm plans

Each row carries 5 concrete steps with what they cost and how long they take — for example, supplying $100–$500 to a lending market for 4–8 weeks, borrowing a small amount once and repaying it, then topping up in a later week. Steps are chosen by the protocol's category and filled with its own name and chains. Nothing here promises an airdrop: the board says which protocols record no token and what using them would look like if one ever launches.

<sub>Entered on [make.fun](https://make.fun/?ref=16hpme30&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
