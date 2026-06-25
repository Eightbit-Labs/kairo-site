const ti = require('technicalindicators');

function analyze(candles) {
  if (!candles || candles.length < 26) return null;

  const closes = candles.map(c => c.close);
  const volumes = candles.map(c => c.volume);
  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);

  const rsiValues = ti.RSI.calculate({ values: closes, period: 14 });
  const rsi = rsiValues[rsiValues.length - 1];

  const macdResult = ti.MACD.calculate({
    values: closes,
    fastPeriod: 12,
    slowPeriod: 26,
    signalPeriod: 9,
    SimpleMAOscillator: false,
    SimpleMASignal: false
  });
  const macd = macdResult[macdResult.length - 1];

  const avgVolume20 = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const currentVolume = volumes[volumes.length - 1];
  const volumeRatio = currentVolume / avgVolume20;

  const sma20Values = ti.SMA.calculate({ values: closes, period: 20 });
  const sma50Values = ti.SMA.calculate({ values: closes, period: 50 });
  const sma20 = sma20Values[sma20Values.length - 1];
  const sma50 = sma50Values[sma50Values.length - 1];
  const currentPrice = closes[closes.length - 1];

  const prevClose = closes[closes.length - 2];
  const priceChange = (currentPrice - prevClose) / prevClose;

  let score = 0;
  let action = 'HOLD';
  const signals = [];

  // RSI scoring
  if (rsi > 55 && rsi < 75) { score += 0.25; signals.push(`RSI ${rsi.toFixed(1)} bullish zone`); }
  else if (rsi < 45 && rsi > 25) { score -= 0.25; signals.push(`RSI ${rsi.toFixed(1)} bearish zone`); }
  else if (rsi >= 75) { score -= 0.15; signals.push(`RSI ${rsi.toFixed(1)} overbought — caution`); }
  else if (rsi <= 25) { score += 0.1; signals.push(`RSI ${rsi.toFixed(1)} oversold — potential reversal`); }

  // MACD scoring
  if (macd) {
    if (macd.MACD > macd.signal && macd.histogram > 0) {
      score += 0.3; signals.push('MACD bullish crossover');
    } else if (macd.MACD < macd.signal && macd.histogram < 0) {
      score -= 0.3; signals.push('MACD bearish crossover');
    }
    if (macd.histogram > 0 && macdResult.length >= 2) {
      const prevHisto = macdResult[macdResult.length - 2].histogram;
      if (macd.histogram > prevHisto) { score += 0.1; signals.push('MACD histogram expanding bullish'); }
    }
  }

  // Volume scoring
  if (volumeRatio > 1.5) { score += 0.15; signals.push(`Volume ${volumeRatio.toFixed(1)}x above average`); }
  else if (volumeRatio < 0.7) { score -= 0.1; signals.push('Volume below average — weak conviction'); }

  // Price vs moving averages
  if (currentPrice > sma20 && sma20 > sma50) { score += 0.2; signals.push('Price above SMA20 > SMA50 (bullish alignment)'); }
  else if (currentPrice < sma20 && sma20 < sma50) { score -= 0.2; signals.push('Price below SMA20 < SMA50 (bearish alignment)'); }

  // Recent price change momentum
  if (priceChange > 0.01) { score += 0.1; signals.push(`Strong positive price change +${(priceChange * 100).toFixed(2)}%`); }
  else if (priceChange < -0.01) { score -= 0.1; signals.push(`Negative price change ${(priceChange * 100).toFixed(2)}%`); }

  if (score >= 0.4) action = 'BUY';
  else if (score <= -0.4) action = 'SELL';

  return {
    strategy: 'momentum',
    action,
    score: Math.max(-1, Math.min(1, score)),
    signals,
    indicators: { rsi, macd: macd || null, sma20, sma50, volumeRatio, priceChange }
  };
}

module.exports = { analyze };
