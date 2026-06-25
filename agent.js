require('dotenv').config();
const db = require('./db');
const TraderAgent = require('./agent/trader-agent');
const broadcaster = require('./ws/broadcaster');

const SYMBOLS = (process.env.SYMBOLS || 'AAPL,TSLA,NVDA,SPY,QQQ').split(',').map(s => s.trim()).filter(Boolean);
const ENABLED_STRATEGIES = (process.env.ENABLED_STRATEGIES || 'momentum,mean-reversion,breakout').split(',').map(s => s.trim()).filter(Boolean);
const INTERVAL_MS = parseInt(process.env.TRADE_INTERVAL_MS) || 10 * 60 * 1000;
const STARTING_CASH = parseFloat(process.env.STARTING_CASH) || 10000;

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

const MIN_CONFIDENCE = pctEnv('MIN_CONFIDENCE', 0.5);
const STOP_LOSS_COOLDOWN_MS = (parseInt(process.env.STOP_LOSS_COOLDOWN_MIN) || 60) * 60 * 1000;

async function main() {
  await db.initialize();

  const agent = new TraderAgent({
    symbols: SYMBOLS,
    enabledStrategies: ENABLED_STRATEGIES,
    riskParams,
    startingCash: STARTING_CASH,
    apiKey: process.env.AI_API_KEY,
    model: process.env.AI_MODEL,
    broadcaster,
    minConfidence: MIN_CONFIDENCE,
    stopLossCooldownMs: STOP_LOSS_COOLDOWN_MS
  });

  // Expose agent to server process via control route if running in same process
  try {
    const controlRoute = require('./routes/control');
    controlRoute.setAgent(agent);
  } catch {}

  await agent.start();

  // Recurring interval
  const interval = setInterval(async () => {
    try {
      agent.nextCycleAt = new Date(Date.now() + INTERVAL_MS).toISOString();
      await agent.runCycle();
    } catch (err) {
      console.error('[HermesTrader] Cycle error:', err);
    }
  }, INTERVAL_MS);

  agent.nextCycleAt = new Date(Date.now() + INTERVAL_MS).toISOString();

  process.on('SIGINT', async () => {
    console.log('\n[HermesTrader] Shutting down...');
    clearInterval(interval);
    try {
      const { close } = require('./shared/hermes-memory');
      await close();
    } catch {}
    process.exit(0);
  });

  console.log(`[HermesTrader] Agent running. Next cycle in ${INTERVAL_MS / 60000} min.`);
}

main().catch(err => {
  console.error('[HermesTrader] Fatal error:', err);
  process.exit(1);
});
