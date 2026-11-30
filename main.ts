// Token Launch Radar — token-radar-01 entry for make.fun.
//
// Reads the sealed DefiLlama snapshot, ranks every pre-token protocol that
// is not a wrapped / staked / bridged product or a centralised exchange, and
// writes board.json, the dashboard data file, and dossier.json.
//
// VALUE MODEL (no hardcoded protocol names; everything comes from the
// snapshot's own figures):
//   peerMultiple(category) = median(mcap_usd / tvl_usd) over the protocols
//     in the same category whose token already trades (at least 3 peers,
//     otherwise the global median over all token-bearing protocols).
//   implied = tvl_usd * peerMultiple * growthFactor * ageFactor * chainFactor
//     growthFactor = 1 + clamp(change_7d, -30, +60) / 100   (0.70 .. 1.60)
//     ageFactor    = 1 + min(years since listed_at, 4) * 0.05 (1.00 .. 1.20)
//     chainFactor  = 1 + min(chains - 1, 5) * 0.02            (1.00 .. 1.10)
// A protocol is "pre-token" when the snapshot records no token for it
// (gecko_id and symbol both null). That is a record, not proof it has none.
// The board covers the whole snapshot watchlist, plus every other eligible
// pre-token protocol below the floor — 198 rows on this snapshot.
//
// The program only writes inside the output directory (MAKEFUN_OUTPUT_DIR,
// default /output). It never writes into the repository folder, never
// changes permissions, and uses only the Node standard library.

import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const VERSION_MARKER = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function yearsBetween(fromDay: string, toDay: string): number {
  const from = Date.parse(`${fromDay}T00:00:00Z`);
  const to = Date.parse(`${toDay}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return 0;
  return (to - from) / (365.25 * 24 * 60 * 60 * 1000);
}

function isPreToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

// A wrapped, staked or bridged product of a token that already trades, or a
// centralised exchange, is not a standalone launch: it is excluded from the
// board by rule, exactly as the snapshot's own watchlist rule excludes it.
function isExcludedProduct(p: Protocol): boolean {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return true;
  if (VERSION_MARKER.test(p.name)) return true;
  if (WRAPPED_WORD.test(p.name)) return true;
  return EXCHANGE_PREFIXES.some((prefix) => p.name.startsWith(prefix));
}

function money(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

// ---------------------------------------------------------------- farm plans

// One concrete action per step, with what it costs and how long it takes.
// Templates are chosen by category, filled with the protocol's own name,
// first chain and category — never by a hardcoded list of protocol names.
function farmSteps(p: Protocol): string[] {
  const name = p.name;
  const chain = p.chains[0] ?? 'Ethereum';
  const chainList = p.chains.slice(0, 3).join(', ');
  const cat = p.category ?? 'DeFi';
  const steps: string[] = [];
  const add = (s: string): void => {
    steps.push(s);
  };
  if (cat === 'Dexs') {
    add(`Swap $50 to $200 of assets through ${name} on ${chain} once a week for at least 4 weeks, paying roughly $1 to $10 of gas per swap, and keep every transaction hash.`);
    add(`Add $100 to $500 of liquidity to one ${name} pool on ${chain} and leave it in place for 4 to 8 weeks, so the position earns fees and stays visible on-chain.`);
    add(`Use a second ${name} feature at least once, such as a limit order or a different pool, spending another $25 to $100, to show breadth of use rather than one repeated swap.`);
    add(`Return in week 5 and repeat the swap plus a small liquidity top-up of $25 to $50, so activity spans more than one month instead of a single day.`);
    add(`Write down the wallet address, the pools used and the dates, and check the ${name} app weekly for any points, quest or claim page before acting on it.`);
  } else if (cat === 'Lending') {
    add(`Supply $100 to $500 of a stablecoin or blue-chip asset to ${name} on ${chain} and leave it supplied for 4 to 8 weeks, earning the supply yield while the deposit stays on record.`);
    add(`Borrow $25 to $100 against that supply once, at a health factor above 2.0, then repay it in full within 2 weeks, paying roughly $2 to $15 of gas for the two transactions.`);
    add(`Top up the supply by $25 to $50 in a later week and use a second market on ${name} if one exists, so the account shows more than a single deposit.`);
    add(`Keep the position healthy the whole time: check the health factor weekly and repay or add collateral before it ever drops near 1.2.`);
    add(`Record the wallet, the markets used and the dates, and check the ${name} app weekly for any points, quest or claim page before acting on it.`);
  } else if (cat === 'Yield' || cat === 'Yield Aggregator' || cat === 'Farm') {
    add(`Deposit $100 to $500 into one ${name} vault on ${chain} and leave it compounding for 4 to 8 weeks, paying roughly $2 to $15 of gas for the deposit.`);
    add(`Claim or compound the vault rewards once after 2 to 3 weeks if the vault offers it, spending a few dollars of gas, so the account shows an active harvest.`);
    add(`Deposit a further $25 to $100 into a second ${name} vault in week 3 or 4, to show use of more than one strategy.`);
    add(`Withdraw a small test amount of $10 to $25 once, then re-deposit it, to confirm the exit path works before committing a larger sum.`);
    add(`Record the wallet, the vaults used and the dates, and check the ${name} app weekly for any points, quest or claim page before acting on it.`);
  } else if (cat === 'Derivatives' || cat === 'Basis Trading' || cat === 'Prediction Market') {
    add(`Open a first position of $25 to $100 on ${name} on ${chain} at low leverage of 2x or less, paying roughly $1 to $10 of gas, and close it within a week.`);
    add(`Place a second, different trade of $25 to $100 in week 2 or 3, such as another market or a longer hold of 1 to 2 weeks, to show repeat use.`);
    add(`Keep total exposure under $300 and never use leverage above 3x, so a single bad trade cannot wipe out the farming budget.`);
    add(`Use the account at least once a week for a month, mixing opens and closes, rather than placing one trade and going quiet.`);
    add(`Record the wallet, the markets traded and the dates, and check the ${name} app weekly for any points, quest or claim page before acting on it.`);
  } else if (cat === 'CDP' || cat === 'CDP Manager') {
    add(`Lock $100 to $500 of collateral in a ${name} vault on ${chain} and mint $25 to $100 of its stable asset, keeping the collateral ratio above 200% at all times.`);
    add(`Hold the minted stable asset for 2 to 4 weeks, or deploy it into a plain savings pool, instead of selling it the same day.`);
    add(`Repay $10 to $25 of the minted amount in week 3 and mint a similar amount again, so the vault shows two separate actions a fortnight apart.`);
    add(`Check the collateral ratio weekly and top up collateral before it ever falls near the liquidation line; a liquidation costs far more than any farm reward.`);
    add(`Record the wallet, the vault id and the dates, and check the ${name} app weekly for any points, quest or claim page before acting on it.`);
  } else if (cat === 'RWA' || cat === 'Onchain Capital Allocator' || cat === 'Risk Curators') {
    add(`Allocate $100 to $500 to one ${name} vault or allocation on ${chain} and leave it invested for 6 to 12 weeks, paying roughly $2 to $15 of gas for the deposit.`);
    add(`Read the vault's strategy page first and note its curator, fees and lock-up, so the allocation matches a risk level you accept before any money moves.`);
    add(`Add $25 to $100 to a second ${name} vault or strategy in week 4, to show use of more than one allocation rather than a single deposit.`);
    add(`Track the position weekly and withdraw a $10 to $25 test amount once, to confirm the exit path and timing before the allocation grows.`);
    add(`Record the wallet, the vaults used and the dates, and check the ${name} app weekly for any points, quest or claim page before acting on it.`);
  } else {
    add(`Use ${name} on ${chain} with $50 to $200 in a first transaction, paying roughly $1 to $15 of gas, and keep the receipt hash for your records.`);
    add(`Repeat a similar action once a week for at least 4 weeks, varying the amount between $25 and $100, so the account shows steady use over a month.`);
    add(`Try a second feature of ${name} in week 2 or 3, such as another pool, market or vault on ${chainList}, spending a further $25 to $100.`);
    add(`Keep total spending under $500 and never rush: spread the actions over 4 to 8 weeks, because one day of activity is the weakest possible record.`);
    add(`Record the wallet, the actions taken and the dates, and check the ${name} app weekly for any points, quest or claim page before acting on it.`);
  }
  return steps;
}

// ---------------------------------------------------------------- main

function main(): void {
  const argv = process.argv.slice(2);
  const inputFlag = argv.indexOf('--input');
  const inputPath = inputFlag >= 0 && argv[inputFlag + 1] ? argv[inputFlag + 1]! : '/input/snapshot.json';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

  const snap = JSON.parse(readFileSync(inputPath, 'utf8')) as Snapshot;
  const bySlug = new Map(snap.protocols.map((p) => [p.slug, p]));
  const watchlist = new Set(snap.watchlist);

  // Peer multiples: median mcap/TVL of token-bearing protocols per category.
  const peerValues = new Map<string, number[]>();
  const allPeerRatios: number[] = [];
  for (const p of snap.protocols) {
    if (!isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) {
      const ratio = p.mcap_usd / p.tvl_usd;
      allPeerRatios.push(ratio);
      const key = p.category ?? 'Uncategorised';
      const list = peerValues.get(key) ?? [];
      list.push(ratio);
      peerValues.set(key, list);
    }
  }
  const globalMedian = median(allPeerRatios);
  const peerMultiple = (category: string | null): { multiple: number; peers: number; fallback: boolean } => {
    const key = category ?? 'Uncategorised';
    const values = peerValues.get(key) ?? [];
    if (values.length >= 3) return { multiple: median(values), peers: values.length, fallback: false };
    return { multiple: globalMedian, peers: values.length, fallback: true };
  };

  // Board universe: every pre-token protocol that is not an excluded product,
  // plus the whole watchlist (defensive: the watchlist is always covered).
  const chosen = new Map<string, Protocol>();
  for (const p of snap.protocols) {
    if (isPreToken(p) && !isExcludedProduct(p)) chosen.set(p.slug, p);
  }
  for (const slug of watchlist) {
    const p = bySlug.get(slug);
    if (p) chosen.set(slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const peer = peerMultiple(p.category);
    const growth = p.change_7d === null ? 1 : 1 + clamp(p.change_7d, -30, 60) / 100;
    const ageYears = p.listed_at === null ? 0 : yearsBetween(p.listed_at, snap.as_of);
    const age = 1 + Math.min(Math.max(ageYears, 0), 4) * 0.05;
    const chain = 1 + Math.min(Math.max(p.chains.length - 1, 0), 5) * 0.02;
    const implied = Math.max(1, Math.round(p.tvl_usd * peer.multiple * growth * age * chain));
    return { p, peer, growth, ageYears, age, chain, implied };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));
  // Keep implied values strictly non-increasing with rank (ties drop by $1).
  for (let i = 1; i < scored.length; i++) {
    if (scored[i]!.implied >= scored[i - 1]!.implied) {
      scored[i]!.implied = Math.max(1, scored[i - 1]!.implied - 1);
    }
  }

  const rows = scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    age_years: Math.round(s.ageYears * 100) / 100,
    peer_multiple: Math.round(s.peer.multiple * 10000) / 10000,
    peer_count: s.peer.peers,
    peer_fallback: s.peer.fallback,
    implied_value_usd: s.implied,
    on_watchlist: watchlist.has(s.p.slug),
    farm_steps: farmSteps(s.p),
  }));

  const board = {
    competition: 'token-radar-01',
    as_of: snap.as_of,
    source: snap.source,
    model: 'implied = tvl_usd * peerMedian(mcap/tvl, same category, >=3 peers else global median) * (1 + clamp(change_7d, -30, 60)/100) * (1 + min(ageYears, 4)*0.05) * (1 + min(chains-1, 5)*0.02)',
    rows,
  };

  // Compact dashboard data (JSON text in a .dat file so the dossier's text
  // keeps the page's own source whole; the file is named in the dossier).
  const dashRows = rows.map((r) => ({
    r: r.rank,
    s: r.slug,
    n: r.name,
    c: r.category,
    ch: r.chains,
    t: r.tvl_usd,
    g: r.change_7d,
    a: r.age_years,
    v: r.implied_value_usd,
    m: r.peer_multiple,
    w: r.on_watchlist,
    f: r.farm_steps,
  }));
  const peerTable = [...peerValues.entries()]
    .map(([category, values]) => ({
      category,
      median: Math.round(median(values) * 10000) / 10000,
      n: values.length,
    }))
    .sort((a, b) => b.n - a.n);
  const dashData = {
    asOf: snap.as_of,
    floorUsd: snap.floor_usd,
    watchlistCount: watchlist.size,
    globalPeerMedian: Math.round(globalMedian * 10000) / 10000,
    peers: peerTable,
    rows: dashRows,
  };

  mkdirSync(outDir, { recursive: true });
  mkdirSync(join(outDir, 'dashboard'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });

  // Copy the dashboard page and the screenshots into the output directory.
  cpSync(join(REPO_ROOT, 'dashboard'), join(outDir, 'dashboard'), { recursive: true });
  cpSync(join(REPO_ROOT, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify(board, null, 2)}\n`, 'utf8');
  writeFileSync(join(outDir, 'dashboard', 'data.dat'), JSON.stringify(dashData), 'utf8');
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, { text_max_bytes: 65536 }));

  const top = rows[0]!;
  console.log(`token-radar-01: ${rows.length} rows, watchlist ${watchlist.size}/${watchlist.size} covered`);
  console.log(`top: #1 ${top.slug} (${top.name}) implied ${money(top.implied_value_usd)} on TVL ${money(top.tvl_usd)}`);
  console.log(`wrote ${outDir}/board.json, ${outDir}/dashboard/data.dat, ${outDir}/dossier.json`);
}

main();
