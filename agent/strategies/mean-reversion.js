const ti = require('technicalindicators');

function analyze(candles) {
  if (!candles || candles.length < 20) return null;

  const closes = candles.map(c => c.close);
  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);
  const currentPrice = closes[closes.length - 1];

  const bbValues = ti.BollingerBands.calculate({ values: closes, period: 20, stdDev: 2 });
  const bb = bbValues[bbValues.length - 1];

  const sma20 = bb ? bb.middle : null;
  const deviation = sma20 ? (currentPrice - sma20) / sma20 : 0;

  const rsiValues = ti.RSI.calculate({ values: closes, period: 14 });
  const rsi = rsiValues[rsiValues.length - 1];

  const stochValues = ti.Stochastic.calculate({
    high: highs, low: lows, close: closes,
    period: 14, signalPeriod: 3
  });
  const stoch = stochValues[stochValues.length - 1];

  let score = 0;
  let action = 'HOLD';
  const signals = [];

  if (!bb) return null;

  const bbRange = bb.upper - bb.lower;
  const bbPosition = bbRange > 0 ? (currentPrice - bb.lower) / bbRange : 0.5;

  // Bollinger Band position — mean reversion: buy low band, sell high band
  if (bbPosition < 0.15) {
    score += 0.4;
    signals.push(`Price near lower BB (${(bbPosition * 100).toFixed(0)}th percentile) — oversold`);
  } else if (bbPosition > 0.85) {
    score -= 0.4;
    signals.push(`Price near upper BB (${(bbPosition * 100).toFixed(0)}th percentile) — overbought`);
  } else if (bbPosition > 0.45 && bbPosition < 0.55) {
    signals.push('Price at BB midpoint — no clear mean-reversion signal');
  }

  // RSI extremes support mean reversion
  if (rsi < 30) { score += 0.25; signals.push(`RSI ${rsi.toFixed(1)} oversold — supports long reversion`); }
  else if (rsi > 70) { score -= 0.25; signals.push(`RSI ${rsi.toFixed(1)} overbought — supports short reversion`); }

  // Stochastic
  if (stoch) {
    if (stoch.k < 20 && stoch.d < 20) { score += 0.2; signals.push(`Stochastic ${stoch.k.toFixed(0)}/%K oversold`); }
    else if (stoch.k > 80 && stoch.d > 80) { score -= 0.2; signals.push(`Stochastic ${stoch.k.toFixed(0)}/%K overbought`); }
  }

  // Deviation from mean — stronger reversion pull the further away
  if (Math.abs(deviation) > 0.04) {
    const devScore = Math.min(0.15, Math.abs(deviation) * 2);
    if (deviation < 0) { score += devScore; signals.push(`${(Math.abs(deviation) * 100).toFixed(1)}% below SMA20 — stretched`); }
    else { score -= devScore; signals.push(`${(deviation * 100).toFixed(1)}% above SMA20 — stretched`); }
  }

  if (score >= 0.25) action = 'BUY';
  else if (score <= -0.25) action = 'SELL';

  return {
    strategy: 'mean-reversion',
    action,
    score: Math.max(-1, Math.min(1, score)),
    signals,
    indicators: {
      bbUpper: bb.upper, bbMiddle: bb.middle, bbLower: bb.lower, bbPosition,
      deviation, rsi, stochK: stoch?.k, stochD: stoch?.d
    }
  };
}

module.exports = { analyze };
