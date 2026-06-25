require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const db = require('./db');
const broadcaster = require('./ws/broadcaster');
const tradesRoute = require('./routes/trades');
const positionsRoute = require('./routes/positions');
const signalsRoute = require('./routes/signals');
const controlRoute = require('./routes/control');
const watchlistRoute = require('./routes/watchlist');
const weightsRoute = require('./routes/weights');
const settingsRoute = require('./routes/settings');
const { createWebhookHandler } = require('./tradingview/webhook-handler');
const TraderAgent = require('./agent/trader-agent');

const PORT = parseInt(process.env.PORT) || 3002;
const SYMBOLS = (process.env.SYMBOLS || 'AAPL,TSLA,NVDA,SPY,QQQ').split(',').map(s => s.trim()).filter(Boolean);
let ENABLED_STRATEGIES = (process.env.ENABLED_STRATEGIES || 'momentum,mean-reversion,breakout').split(',').map(s => s.trim()).filter(Boolean);
const INTERVAL_MS = parseInt(process.env.TRADE_INTERVAL_MS) || 10 * 60 * 1000;
const STARTING_CASH = parseFloat(process.env.STARTING_CASH) || 10000;

// Parse an env percentage that may legitimately be 0 (which disables the feature)
const pctEnv = (key, fallback) => {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const n = parseFloat(raw);
  return Number.isNaN(n) ? fallback : n;
};

const riskParams = {
  maxPositionPct: parseFloat(process.env.MAX_POSITION_PCT) || 0.20,
  stopLossPct: parseFloat(process.env.STOP_LOSS_PCT) || 0.05,
  maxDailyDrawdownPct: parseFloat(process.env.MAX_DAILY_DRAWDOWN_PCT) || 0.10,
  maxOpenPositions: parseInt(process.env.MAX_OPEN_POSITIONS) || 5,
  takeProfitPct: pctEnv('TAKE_PROFIT_PCT', 0.15),
  trailingStopPct: pctEnv('TRAILING_STOP_PCT', 0.07)
};

let MIN_CONFIDENCE = pctEnv('MIN_CONFIDENCE', 0.5);
let MIN_EXIT_CONFIDENCE = pctEnv('MIN_EXIT_CONFIDENCE', 0.30);
let STOP_LOSS_COOLDOWN_MS = (parseInt(process.env.STOP_LOSS_COOLDOWN_MIN) || 60) * 60 * 1000;

// Returns milliseconds until the next 8:30 AM America/Chicago time.
function msUntilNext830CT() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
    hour12: false
  }).formatToParts(now).reduce((acc, p) => {
    if (p.type !== 'literal') acc[p.type] = parseInt(p.value);
    return acc;
  }, {});

  // Derive CT's UTC offset in minutes from the live difference
  const utcMod = now.getUTCHours() * 60 + now.getUTCMinutes();
  const ctMod  = parts.hour * 60 + parts.minute;
  let offsetMin = ((utcMod - ctMod) % 1440 + 1440) % 1440;
  if (offsetMin > 720) offsetMin -= 1440;

  // Today's 8:30 AM CT expressed as a UTC Date
  const target = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 8, 30, 0, 0));
  target.setTime(target.getTime() + offsetMin * 60 * 1000);

  // If already past, push to tomorrow
  if (target.getTime() <= now.getTime() + 1000) {
    target.setTime(target.getTime() + 24 * 60 * 60 * 1000);
  }

  return target.getTime() - now.getTime();
}

function scheduleMarketOpenCycle(agent) {
  const delay = msUntilNext830CT();
  const fireAt = new Date(Date.now() + delay).toLocaleString('en-US', { timeZone: 'America/Chicago' });
  console.log(`[Agent] Market-open cycle scheduled for ${fireAt} CT (in ${Math.round(delay / 60000)} min)`);

  setTimeout(async () => {
    console.log('[Agent] 8:30 AM CT — forcing market-open cycle');
    try {
      agent.nextCycleAt = new Date(Date.now() + INTERVAL_MS).toISOString();
      await agent.runCycle();
    } catch (err) {
      console.error('[Agent] Market-open cycle error:', err);
    }
    scheduleMarketOpenCycle(agent); // reschedule for next day
  }, delay);
}

async function main() {
  await db.initialize();

  // Load DB-persisted setting overrides (take precedence over env on restart)
  const [dbMinConf, dbCooldown, dbStrategies, dbMaxPos, dbStopLoss, dbDrawdown, dbMaxPositions, dbTakeProfit, dbTrailing] =
    await Promise.all([
      db.getConfig('min_confidence'),
      db.getConfig('stop_loss_cooldown_min'),
      db.getConfig('enabled_strategies'),
      db.getConfig('max_position_pct'),
      db.getConfig('stop_loss_pct'),
      db.getConfig('max_daily_drawdown_pct'),
      db.getConfig('max_open_positions'),
      db.getConfig('take_profit_pct'),
      db.getConfig('trailing_stop_pct'),
    ]);

  if (dbMinConf       !== null) { MIN_CONFIDENCE = parseFloat(dbMinConf); MIN_EXIT_CONFIDENCE = Math.min(MIN_EXIT_CONFIDENCE, MIN_CONFIDENCE); }
  if (dbCooldown      !== null) STOP_LOSS_COOLDOWN_MS      = parseInt(dbCooldown) * 60 * 1000;
  if (dbStrategies    !== null) ENABLED_STRATEGIES         = dbStrategies.split(',').map(s => s.trim()).filter(Boolean);
  if (dbMaxPos        !== null) riskParams.maxPositionPct  = parseFloat(dbMaxPos);
  if (dbStopLoss      !== null) riskParams.stopLossPct     = parseFloat(dbStopLoss);
  if (dbDrawdown      !== null) riskParams.maxDailyDrawdownPct = parseFloat(dbDrawdown);
  if (dbMaxPositions  !== null) riskParams.maxOpenPositions = parseInt(dbMaxPositions);
  if (dbTakeProfit    !== null) riskParams.takeProfitPct   = parseFloat(dbTakeProfit);
  if (dbTrailing      !== null) riskParams.trailingStopPct = parseFloat(dbTrailing);

  // --- Server ---
  const app = express();
  app.use(cors({ origin: '*' }));
  app.use(express.json());
  app.use('/api/trades', tradesRoute);
  app.use('/api/positions', positionsRoute);
  app.use('/api/signals', signalsRoute);
  app.use('/api/agent', controlRoute);
  app.use('/api/watchlist', watchlistRoute);
  app.use('/api/weights', weightsRoute);
  app.use('/api/settings', settingsRoute);
  app.post('/api/webhook/tradingview', createWebhookHandler({
    secret: process.env.TRADINGVIEW_WEBHOOK_SECRET || null,
    broadcaster
  }));
  app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

  const server = http.createServer(app);
  broadcaster.attach(server);
  server.listen(PORT, () => {
    console.log(`[Server] http://localhost:${PORT}`);
    console.log(`[Server] WebSocket ws://localhost:${PORT}/ws`);
  });

  // --- Agent ---
  const agent = new TraderAgent({
    symbols: SYMBOLS,
    enabledStrategies: ENABLED_STRATEGIES,
    riskParams,
    startingCash: STARTING_CASH,
    apiKey: process.env.AI_API_KEY,
    model: process.env.AI_MODEL,
    broadcaster,
    minConfidence: MIN_CONFIDENCE,
    minExitConfidence: MIN_EXIT_CONFIDENCE,
    stopLossCooldownMs: STOP_LOSS_COOLDOWN_MS
  });

  // Same process — this actually works now
  controlRoute.setAgent(agent);
  watchlistRoute.setAgent(agent);
  settingsRoute.setAgent(agent);

  await agent.start();
  scheduleMarketOpenCycle(agent);

  const interval = setInterval(async () => {
    if (!agent.getStatus().marketOpen) return;
    try {
      agent.nextCycleAt = new Date(Date.now() + INTERVAL_MS).toISOString();
      await agent.runCycle();
    } catch (err) {
      console.error('[Agent] Cycle error:', err);
    }
  }, INTERVAL_MS);

  agent.nextCycleAt = new Date(Date.now() + INTERVAL_MS).toISOString();
  console.log(`[Agent] Running. Next cycle in ${INTERVAL_MS / 60000} min.`);
  console.log(`[Agent] Min confidence: ${(MIN_CONFIDENCE * 100).toFixed(0)}% (entry) / ${(MIN_EXIT_CONFIDENCE * 100).toFixed(0)}% (exit) | Take-profit: ${(riskParams.takeProfitPct * 100).toFixed(0)}% | Trailing: ${(riskParams.trailingStopPct * 100).toFixed(0)}% | Cooldown: ${STOP_LOSS_COOLDOWN_MS / 60000}min`);

  process.on('SIGINT', async () => {
    console.log('\nShutting down...');
    clearInterval(interval);
    try { const { close } = require('./shared/hermes-memory'); await close(); } catch {}
    process.exit(0);
  });
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
