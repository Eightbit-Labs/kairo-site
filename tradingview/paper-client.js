const db = require('../db');

class PaperClient {
  constructor({ startingCash }) {
    this.startingCash = startingCash || 10000;
  }

  async getCashBalance() {
    return db.getCashBalance(this.startingCash);
  }

  async getPortfolioValue(currentPrices) {
    const cash = await this.getCashBalance();
    const positions = await db.getAllPositions();
    let investedValue = 0;
    for (const pos of positions) {
      const price = currentPrices[pos.symbol] || pos.avg_price;
      investedValue += pos.quantity * price;
    }
    return { totalValue: cash + investedValue, cashBalance: cash, investedValue, positions };
  }

  async executeBuy({ symbol, quantity, price, strategy, confidence, reasoning, keySignals, risks, stopLoss, aiRawResponse, stopLossPct, takeProfitPct }) {
    const cash = await this.getCashBalance();
    const cost = quantity * price;

    if (cost > cash) {
      throw new Error(`Insufficient cash: $${cash.toFixed(2)} < $${cost.toFixed(2)}`);
    }

    const existing = await db.getPosition(symbol);
    let newQty, newAvgPrice;

    if (existing && existing.quantity > 0) {
      newQty = existing.quantity + quantity;
      newAvgPrice = (existing.quantity * existing.avg_price + quantity * price) / newQty;
    } else {
      newQty = quantity;
      newAvgPrice = price;
    }

    // Exit levels are based on the resulting average price.
    // Use the AI's stop only if it's a valid long stop (below entry, not absurdly far);
    // never let it widen risk past the configured pct floor.
    const pctFloor = newAvgPrice * (1 - (stopLossPct != null ? stopLossPct : 0.05));
    const validAiStop = stopLoss && stopLoss < newAvgPrice && stopLoss > newAvgPrice * 0.5 ? stopLoss : 0;
    const effectiveStop = Math.max(pctFloor, validAiStop);
    const takeProfit = takeProfitPct ? newAvgPrice * (1 + takeProfitPct) : null;
    const highestPrice = Math.max(existing?.highest_price || 0, price);

    await db.upsertPosition({
      symbol, quantity: newQty, avgPrice: newAvgPrice, strategy,
      stopLoss: effectiveStop, takeProfit, highestPrice
    });
    await db.setCashBalance(cash - cost);

    const tradeId = await db.recordTrade({
      symbol, action: 'BUY', quantity, price, totalValue: cost,
      pnl: 0, strategy, confidence, reasoning, keySignals, risks, stopLoss, aiRawResponse, source: 'agent'
    });

    return { tradeId, symbol, action: 'BUY', quantity, price, cost, cashRemaining: cash - cost };
  }

  async executeSell({ symbol, quantity, price, strategy, confidence, reasoning, keySignals, risks, aiRawResponse }) {
    const position = await db.getPosition(symbol);
    if (!position || position.quantity <= 0) {
      throw new Error(`No position in ${symbol}`);
    }

    const sellQty = Math.min(quantity, position.quantity);
    const proceeds = sellQty * price;
    const costBasis = sellQty * position.avg_price;
    const pnl = proceeds - costBasis;
    const cash = await this.getCashBalance();

    const remainingQty = position.quantity - sellQty;
    await db.upsertPosition({ symbol, quantity: remainingQty, avgPrice: position.avg_price, strategy });
    await db.setCashBalance(cash + proceeds);

    const tradeId = await db.recordTrade({
      symbol, action: 'SELL', quantity: sellQty, price, totalValue: proceeds,
      pnl, strategy, confidence, reasoning, keySignals, risks, aiRawResponse, source: 'agent'
    });

    return { tradeId, symbol, action: 'SELL', quantity: sellQty, price, proceeds, pnl, cashBalance: cash + proceeds };
  }

  // Automatic protective/profit exit: stop-loss, take-profit, or trailing-stop
  async executeExit({ symbol, quantity, price, reason }) {
    const position = await db.getPosition(symbol);
    if (!position || position.quantity <= 0) return null;

    const sellQty = Math.min(quantity, position.quantity);
    const proceeds = sellQty * price;
    const pnl = proceeds - sellQty * position.avg_price;
    const cash = await this.getCashBalance();
    const remainingQty = position.quantity - sellQty;
    const pnlPct = (price - position.avg_price) / position.avg_price * 100;

    await db.upsertPosition({ symbol, quantity: remainingQty, avgPrice: position.avg_price });
    await db.setCashBalance(cash + proceeds);

    const labels = { 'stop-loss': 'Stop-loss', 'take-profit': 'Take-profit', 'trailing-stop': 'Trailing stop' };
    const label = labels[reason] || reason;

    const tradeId = await db.recordTrade({
      symbol, action: 'SELL', quantity: sellQty, price, totalValue: proceeds,
      pnl, strategy: reason, confidence: 1.0,
      reasoning: `${label} triggered at $${price.toFixed(2)} (entry: $${position.avg_price.toFixed(2)}, P&L: ${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%)`,
      source: reason
    });

    await db.recordRiskEvent({
      eventType: `${reason.replace('-', '_')}_triggered`,
      symbol,
      severity: reason === 'take-profit' ? 'info' : 'warning',
      message: `${label}: sold ${sellQty} ${symbol} @ $${price.toFixed(2)}, P&L: $${pnl.toFixed(2)} (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%)`
    });

    return { tradeId, symbol, action: 'SELL', quantity: sellQty, price, pnl, reason };
  }
}

module.exports = PaperClient;
