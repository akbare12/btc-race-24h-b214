# Vol-Scaled True-Anchor Washout Sniper V196-24h — BTC race bot (btc-race-24h-20261130-0200)

A 5-layer vol-scaled washout sniper for the make.fun BTC race (24h). It waits for a
deep, volatility-scaled dip below a true anchor, arms a latched setup, tracks the
trough, and buys the rebound in three staged $161 chunks — one chunk per bar,
matched by explicit client_id. Exits are a hard stop, a take-profit, and a
trailing stop that arms once the position peaks. A $1.50 micro-buy at bar 1436
is guardrail insurance in case no trade ever fills.

## Grade-local

- Net PnL: TBD (grade pending)
- Trades: TBD · Win rate: TBD · Max drawdown: TBD · Rejected: TBD

## Parameters

- k_vol 3.8, anchor offset −79, TP +248 bps, SL −145 bps (stored positive)
- Stages 3 × $161/bar, trough wait 8 bars, rebound +20 bps
- Trailing arm +130 bps, giveback 80 bps · Cooldown 120 bars
- Entry window bars 60–1350 · Buy slippage 30 bps · Max 2 shots
- Latch arming: once armed, the setup stays alive until trigger; the latch
  resets only on a sell fill or on a staging abandon.
