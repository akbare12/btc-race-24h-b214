import { runBars } from './vendor/makefun-bars.ts';
/* Vol-Scaled True-Anchor Washout Sniper V196-24h — BTC race bot (btc-race-24h-20261130-0200) */
let SYM = 'CBBTC';
const MIC = 1000000n;
const KVOL = 3.8;
const OFF = 79;
const TP = 248;
const SL = 145;
const CHUNK = 161n * MIC;
const STAGES = 3;
const TROUGH_WAIT = 8;
const REBOUND = 20;
const TRAIL_ARM = 130;
const TRAIL_GIVE = 80;
const COOLDOWN = 120;
const WIN_LO = 60;
const WIN_HI = 1350;
const BUY_SLIP = 30;
const SELL_SLIP = 100;
const MICRO = 1500000n;
const INS_BAR = 1436;
let closes = [];
let firstOpen = 0;
let armed = false;
let trough = 0;
let troughBar = -1;
let entered = false;
let trigBar = -1;
let shots = 0;
let lastShotBar = -1000;
let stageSent = 0;
let stageFilled = 0;
let pendCid = '';
let attempt = 0;
let lastSentBar = -1;
let peak = 0n;
let exitCid = '';
let exitSent = false;
let prevHolding = false;
let filledTrades = 0;
let microDone = false;
let microSent = false;
function sma(a, len) { const k = Math.min(len, a.length); let s = 0; for (let j = a.length - k; j < a.length; j++) s += a[j]; return s / k; }
function maxLast(a, len) { const k = Math.min(len, a.length); let m = -Infinity; for (let j = a.length - k; j < a.length; j++) if (a[j] > m) m = a[j]; return m; }
function vol60(a) { const k = Math.min(120, a.length - 1); if (k < 2) return 0; let s = 0; for (let j = a.length - k; j < a.length; j++) { const r = Math.abs(a[j] - a[j - 1]) / a[j - 1] * 10000; s += r * r; } return Math.sqrt(s / k) * Math.sqrt(60); }
function onHello(state) { try { const ks = state.symbols.keys(); const first = ks.next(); if (first && first.value) SYM = first.value; } catch (e) { /* keep CBBTC */ } }
function onBatch(state, batch) {
  const bar = state.seq - state.warmupBars;
  const cBig = state.close(SYM);
  if (cBig === null) return [];
  const c = Number(cBig);
  if (firstOpen === 0) { const bars = batch.bars; if (bars && bars.length > 0 && bars[0].o) firstOpen = Number(bars[0].o); else firstOpen = c; }
  closes.push(c);
  const n = closes.length;
  /* resolve fills by explicit client_id, never by decided_bar */
  const fills = batch.fills || [];
  for (const f of fills) {
    if (f.status === 'filled') {
      filledTrades++;
      if (f.client_id === pendCid) { stageFilled++; pendCid = ''; }
      if (f.client_id === exitCid) { exitSent = false; exitCid = ''; armed = false; trough = 0; troughBar = -1; entered = false; trigBar = -1; stageSent = 0; stageFilled = 0; pendCid = ''; peak = 0n; }
      if (f.client_id === 'm1436') microDone = true;
    } else if (f.status === 'rejected') {
      if (f.client_id === pendCid) { pendCid = ''; attempt++; }
      if (f.client_id === exitCid) { exitSent = false; exitCid = ''; }
    }
  }
  const held = state.positions.get(SYM);
  const qty = held ? held.qty : 0n;
  const cost = held ? held.cost : 0n;
  const val = qty > 0n ? state.value(SYM, qty) : 0n;
  const holding = val >= MIC;
  if (holding && !prevHolding) peak = 0n;
  prevHolding = holding;
  const gainUsd = holding ? val - cost : 0n;
  if (holding && gainUsd > peak) peak = gainUsd;
  if (!holding) peak = 0n;
  const gainBps = holding && cost > 0n ? Number(gainUsd * 10000n / cost) : 0;
  const peakBps = holding && cost > 0n ? Number(peak * 10000n / cost) : 0;
  if (state.warmingUp) return [];
  if (n < 50) return [];
  /* guardrail insurance: micro-buy at bar 1436 only when zero trades filled */
  if (bar === INS_BAR && filledTrades === 0 && !microDone && !microSent && state.cash >= 2000000n) { microSent = true; return [{ side: 'buy', symbol: SYM, notional_quote_units: MICRO, max_slippage_bps: BUY_SLIP, client_id: 'm1436' }]; }
  /* exits first while holding; a pending exit blocks new staging */
  if (holding && !exitSent) {
    if (gainBps <= -SL || gainBps >= TP || (peakBps >= TRAIL_ARM && peakBps - gainBps >= TRAIL_GIVE)) {
      exitCid = 'x' + bar;
      exitSent = true;
      return [{ side: 'sell', symbol: SYM, qty: qty, max_slippage_bps: SELL_SLIP, client_id: exitCid }];
    }
  }
  if (exitSent) return [];
  /* latch arming: once armed the setup stays alive and the trough keeps tracking new lows until trigger; reset only on sell fill or staging abandon */
  if (!entered && shots < 2 && bar >= WIN_LO && bar <= WIN_HI && bar - lastShotBar >= COOLDOWN) {
    const v60 = vol60(closes);
    const dynDip = Math.max(130, KVOL * v60);
    const dropHi = (1 - c / maxLast(closes, 480)) * 10000;
    const anchor = Math.min(firstOpen, sma(closes, 360));
    if (!armed) {
      if (dropHi >= dynDip && c <= anchor * (1 - OFF / 10000)) { armed = true; trough = c; troughBar = bar; }
    }
    if (armed) {
      if (c < trough) { trough = c; troughBar = bar; }
      const rebound = (c - trough) / trough * 10000;
      const r5 = n >= 6 ? (c - closes[n - 6]) / closes[n - 6] * 10000 : 0;
      const r30 = n >= 31 ? (c - closes[n - 31]) / closes[n - 31] * 10000 : 0;
      if (bar - troughBar >= TROUGH_WAIT && rebound >= REBOUND && r5 > 0 && r30 >= -40) {
        entered = true; trigBar = bar; shots++; lastShotBar = bar; stageSent = 0; stageFilled = 0; pendCid = '';
      }
    }
  }
  /* staged entry, one chunk per bar, counted from fills; no !holding condition here */
  if (entered) {
    if (stageFilled === 0 && bar - trigBar > 10) { entered = false; armed = false; trough = 0; troughBar = -1; stageSent = 0; stageFilled = 0; pendCid = ''; }
    else if (pendCid === '' && stageSent < STAGES && stageFilled === stageSent && bar > lastSentBar && state.cash >= CHUNK) {
      attempt++;
      const cid = 'c' + trigBar + 's' + (stageSent + 1) + 'a' + attempt;
      pendCid = cid;
      lastSentBar = bar;
      stageSent++;
      return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: BUY_SLIP, client_id: cid }];
    }
  }
  return [];
}
await runBars({ onHello, onBatch });
