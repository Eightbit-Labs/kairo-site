const momentum = require('./momentum');
const meanReversion = require('./mean-reversion');
const breakout = require('./breakout');

const STRATEGIES = { momentum, 'mean-reversion': meanReversion, breakout };

function runStrategies(candles, enabledStrategies = ['momentum', 'mean-reversion', 'breakout']) {
  const results = [];
  for (const name of enabledStrategies) {
    const strat = STRATEGIES[name];
    if (!strat) continue;
    try {
      const result = strat.analyze(candles);
      if (result) results.push(result);
    } catch (err) {
      console.warn(`Strategy ${name} error:`, err.message);
    }
  }
  return results;
}

// Soft weight: +0.15 if weekly agrees, -0.20 if weekly actively disagrees, 0 if neutral
function computeMultiTfAdjustment(dailyScore, weeklyCandles, enabledStrategies) {
  if (!weeklyCandles || weeklyCandles.length < 26) return { adjustment: 0, weeklyAction: 'HOLD', weeklyScore: 0 };

  const weeklyResults = runStrategies(weeklyCandles, enabledStrategies);
  if (!weeklyResults.length) return { adjustment: 0, weeklyAction: 'HOLD', weeklyScore: 0 };

  const weeklyScore = weeklyResults.reduce((s, r) => s + r.score, 0) / weeklyResults.length;
  let weeklyAction = 'HOLD';
  if (weeklyScore >= 0.25) weeklyAction = 'BUY';
  else if (weeklyScore <= -0.25) weeklyAction = 'SELL';

  const NEUTRAL_THRESHOLD = 0.1;
  let adjustment = 0;
  if (Math.abs(weeklyScore) > NEUTRAL_THRESHOLD) {
    const sameDirection = (dailyScore >= 0 && weeklyScore > 0) || (dailyScore <= 0 && weeklyScore < 0);
    adjustment = sameDirection ? 0.15 : -0.20;
  }

  return { adjustment, weeklyAction, weeklyScore: parseFloat(weeklyScore.toFixed(3)) };
}

// Soft signal: linear mapping of P/C ratio to score adjustment
function computeOptionsAdjustment(pcRatio) {
  if (pcRatio == null) return { adjustment: 0, signal: 'unavailable' };

  let adjustment = 0;
  let signal = 'neutral';

  if (pcRatio < 0.5) {
    adjustment = 0.20; signal = 'very bullish';
  } else if (pcRatio < 0.7) {
    adjustment = 0.10; signal = 'bullish';
  } else if (pcRatio <= 1.2) {
    adjustment = 0; signal = 'neutral';
  } else if (pcRatio <= 1.5) {
    adjustment = -0.10; signal = 'bearish';
  } else {
    adjustment = -0.20; signal = 'very bearish';
  }

  return { adjustment, signal };
}

function aggregateSignals(strategyResults, { regime, regimeWeights, multiTf, optionsAdj } = {}) {
  if (!strategyResults.length) return { action: 'HOLD', score: 0, consensus: 0 };

  const weights = regimeWeights || {};

  let weightedScore = 0;
  let totalWeight = 0;
  const votes = { BUY: 0, SELL: 0, HOLD: 0 };

  for (const r of strategyResults) {
    const w = weights[r.strategy] ?? 1.0;
    weightedScore += r.score * w;
    totalWeight += w;
    votes[r.action]++;
  }

  let baseScore = totalWeight > 0 ? weightedScore / totalWeight : 0;

  // Apply multi-TF soft weight
  const mtfAdj = multiTf?.adjustment ?? 0;
  // Apply options soft signal (scaled by 0.5 so it doesn't dominate)
  const optAdj = (optionsAdj?.adjustment ?? 0) * 0.5;

  const finalScore = Math.max(-1, Math.min(1, baseScore + mtfAdj + optAdj));

  let action = 'HOLD';
  if (finalScore >= 0.12 && votes.BUY >= votes.SELL) action = 'BUY';
  else if (finalScore <= -0.12 && votes.SELL >= votes.BUY) action = 'SELL';

  // Directional consensus: of the strategies that took a side, what fraction agree
  // with the net direction. This rewards genuine alignment (e.g. 2 BUY + 1 HOLD =
  // strong) instead of letting abstaining strategies inflate a HOLD "consensus."
  const dir = finalScore > 0 ? 'BUY' : finalScore < 0 ? 'SELL' : 'HOLD';
  const directional = votes.BUY + votes.SELL;
  const consensus = directional > 0
    ? (dir === 'BUY' ? votes.BUY : dir === 'SELL' ? votes.SELL : 0) / directional
    : 0;

  return {
    action,
    score: parseFloat(finalScore.toFixed(3)),
    baseScore: parseFloat(baseScore.toFixed(3)),
    consensus,
    votes,
    regime: regime || 'neutral',
    multiTfAdjustment: mtfAdj,
    optionsAdjustment: optAdj
  };
}

module.exports = { runStrategies, aggregateSignals, computeMultiTfAdjustment, computeOptionsAdjustment };
