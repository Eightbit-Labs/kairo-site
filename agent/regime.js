const ti = require('technicalindicators');
const db = require('../db');

const REGIME_WEIGHTS = {
  trending:  { momentum: 1.4, 'mean-reversion': 0.5, breakout: 1.3 },
  ranging:   { momentum: 0.6, 'mean-reversion': 1.5, breakout: 0.5 },
  volatile:  { momentum: 0.8, 'mean-reversion': 0.8, breakout: 0.7 },
  neutral:   { momentum: 1.0, 'mean-reversion': 1.0, breakout: 1.0 }
};

const MIN_TRADES_FOR_LEARNING = 10;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes wall-clock fallback
const CACHE_CYCLE_INTERVAL = 10;      // refresh every N detectRegime() calls

let weightCache = null;
let cacheExpiresAt = 0;
let cycleCounter = 0;

async function refreshWeightCache() {
  const rows = await db.getAllStrategyPerf();
  if (!rows.length) {
    weightCache = null;
    return;
  }
  const merged = {};
  for (const [regime, defaults] of Object.entries(REGIME_WEIGHTS)) {
    merged[regime] = { ...defaults };
    for (const row of rows) {
      if (row.regime === regime && row.trade_count >= MIN_TRADES_FOR_LEARNING) {
        merged[regime][row.strategy] = row.learned_weight;
      }
    }
  }
  weightCache = merged;
  cacheExpiresAt = Date.now() + CACHE_TTL_MS;
}

function historicalVolatility(closes, period = 20) {
  if (closes.length < period + 1) return 0;
  const recent = closes.slice(-(period + 1));
  const logReturns = [];
  for (let i = 1; i < recent.length; i++) {
    logReturns.push(Math.log(recent[i] / recent[i - 1]));
  }
  const mean = logReturns.reduce((a, b) => a + b, 0) / logReturns.length;
  const variance = logReturns.reduce((s, r) => s + (r - mean) ** 2, 0) / logReturns.length;
  return Math.sqrt(variance * 252); // annualized
}

async function detectRegime(candles) {
  if (!candles || candles.length < 28) {
    return { regime: 'neutral', adx: null, volatility: null, weights: REGIME_WEIGHTS.neutral, defaultWeights: REGIME_WEIGHTS.neutral };
  }

  const closes = candles.map(c => c.close);
  const highs  = candles.map(c => c.high);
  const lows   = candles.map(c => c.low);

  const adxResults = ti.ADX.calculate({ close: closes, high: highs, low: lows, period: 14 });
  const adxEntry = adxResults[adxResults.length - 1];
  const adx = adxEntry ? adxEntry.adx : null;

  const hv = historicalVolatility(closes, 20);
  const highVol = hv > 0.40;

  let regime;
  if (adx !== null && adx > 25 && !highVol) {
    regime = 'trending';
  } else if (adx !== null && adx < 20 && !highVol) {
    regime = 'ranging';
  } else if (highVol) {
    regime = 'volatile';
  } else {
    regime = 'neutral';
  }

  cycleCounter++;
  if (!weightCache || cycleCounter >= CACHE_CYCLE_INTERVAL || Date.now() > cacheExpiresAt) {
    cycleCounter = 0;
    try {
      await refreshWeightCache();
    } catch (err) {
      console.warn('[Regime] Weight cache refresh failed, using defaults:', err.message);
    }
  }

  const defaultWeights = REGIME_WEIGHTS[regime];
  const effectiveWeights = (weightCache && weightCache[regime]) || defaultWeights;

  return {
    regime,
    adx: adx !== null ? parseFloat(adx.toFixed(2)) : null,
    volatility: parseFloat((hv * 100).toFixed(2)),
    weights: effectiveWeights,
    defaultWeights
  };
}

module.exports = { detectRegime, REGIME_WEIGHTS };
