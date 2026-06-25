const db = require('../db');

const MIN_TRADES = 10;
const EMA_ALPHA  = 0.3;
const WEIGHT_MIN = 0.3;
const WEIGHT_MAX = 2.0;

function computeLearnedWeight(perf, defaultWeight) {
  if (!perf || perf.trade_count < MIN_TRADES) {
    return perf ? perf.learned_weight : defaultWeight;
  }
  const winRate   = perf.win_count / perf.trade_count;
  const wrf       = 0.5 + winRate;                                             // 0.5x – 1.5x
  const rawWeight = Math.min(WEIGHT_MAX, Math.max(WEIGHT_MIN, defaultWeight * wrf));
  const blended   = EMA_ALPHA * rawWeight + (1 - EMA_ALPHA) * perf.learned_weight;
  return parseFloat(Math.min(WEIGHT_MAX, Math.max(WEIGHT_MIN, blended)).toFixed(4));
}

async function attributeCompletedTrade({ symbol, action, pnl, regime, entryTime, exitTime, strategies, defaultWeights }) {
  if (action !== 'SELL') return;
  const isWin = pnl > 0;

  for (const stratName of strategies) {
    const signals = await db.getSignalsForAttribution(symbol, stratName, entryTime, exitTime);
    const attributionRegime = (signals[0] && signals[0].regime) || regime;
    if (!attributionRegime) continue;

    const defaultWeight = (defaultWeights && defaultWeights[stratName]) != null
      ? defaultWeights[stratName]
      : 1.0;

    const existing  = await db.getStrategyPerf(stratName, attributionRegime);
    const projected = existing ? {
      trade_count:    existing.trade_count + 1,
      win_count:      existing.win_count + (isWin ? 1 : 0),
      total_pnl:      existing.total_pnl + pnl,
      learned_weight: existing.learned_weight
    } : {
      trade_count:    1,
      win_count:      isWin ? 1 : 0,
      total_pnl:      pnl,
      learned_weight: defaultWeight
    };

    const newWeight = computeLearnedWeight(projected, defaultWeight);

    await db.upsertStrategyPerf({
      strategy:  stratName,
      regime:    attributionRegime,
      winDelta:  isWin ? 1 : 0,
      pnl,
      newWeight
    });

    const winRate = (projected.win_count / projected.trade_count * 100).toFixed(0);
    console.log(`[WeightLearner] ${stratName}/${attributionRegime}: trades=${projected.trade_count} winRate=${winRate}% → weight=${newWeight}`);
  }
}

module.exports = { attributeCompletedTrade, computeLearnedWeight };
