const ti = require('technicalindicators');

function analyze(candles) {
  if (!candles || candles.length < 20) return null;

  const closes = candles.map(c => c.close);
  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);
  const volumes = candles.map(c => c.volume);
  const currentPrice = closes[closes.length - 1];
  const currentVolume = volumes[volumes.length - 1];

  // 20-period high/low for breakout levels
  const recent20Highs = highs.slice(-21, -1);
  const recent20Lows = lows.slice(-21, -1);
  const resistance = Math.max(...recent20Highs);
  const support = Math.min(...recent20Lows);

  // ATR for volatility context
  const atrValues = ti.ATR.calculate({ high: highs, low: lows, close: closes, period: 14 });
  const atr = atrValues[atrValues.length - 1];

  const avgVolume = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const volumeRatio = currentVolume / avgVolume;

  // Price vs breakout levels
  const distFromResistance = (resistance - currentPrice) / currentPrice;
  const distFromSupport = (currentPrice - support) / currentPrice;
  const atrPct = currentPrice > 0 ? atr / currentPrice : 0;

  let score = 0;
  let action = 'HOLD';
  const signals = [];

  // Upward breakout: price breaks above 20-period resistance with volume
  if (distFromResistance < -0.001) {
    score += 0.5;
    signals.push(`Breakout above 20-period resistance $${resistance.toFixed(2)}`);
    if (volumeRatio > 1.3) { score += 0.2; signals.push('Volume confirming breakout'); }
  } else if (distFromResistance < 0.01) {
    score += 0.2;
    signals.push(`Approaching resistance $${resistance.toFixed(2)} (${(distFromResistance * 100).toFixed(2)}% away)`);
  }

  // Downward breakdown
  if (distFromSupport < -0.001) {
    score -= 0.5;
    signals.push(`Breakdown below 20-period support $${support.toFixed(2)}`);
    if (volumeRatio > 1.3) { score -= 0.2; signals.push('Volume confirming breakdown'); }
  } else if (distFromSupport < 0.01) {
    score -= 0.2;
    signals.push(`Near support $${support.toFixed(2)} — breakdown risk`);
  }

  // ATR context — high ATR means larger expected moves
  if (atrPct > 0.025) signals.push(`High volatility: ATR ${(atrPct * 100).toFixed(2)}% of price`);

  // Volume confirmation
  if (volumeRatio > 2.0) { score += 0.1 * Math.sign(score); signals.push(`Extreme volume ${volumeRatio.toFixed(1)}x — strong conviction`); }

  if (score >= 0.4) action = 'BUY';
  else if (score <= -0.4) action = 'SELL';

  return {
    strategy: 'breakout',
    action,
    score: Math.max(-1, Math.min(1, score)),
    signals,
    indicators: {
      resistance, support, atr, atrPct, volumeRatio,
      distFromResistance, distFromSupport
    }
  };
}

module.exports = { analyze };
