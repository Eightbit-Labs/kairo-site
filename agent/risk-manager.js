const db = require('../db');

class RiskManager {
  constructor({ maxPositionPct, stopLossPct, maxDailyDrawdownPct, maxOpenPositions, startingCash, takeProfitPct, trailingStopPct }) {
    this.maxPositionPct = maxPositionPct || 0.20;
    this.stopLossPct = stopLossPct || 0.05;
    this.maxDailyDrawdownPct = maxDailyDrawdownPct || 0.10;
    this.maxOpenPositions = maxOpenPositions || 5;
    this.startingCash = startingCash || 10000;
    // 0 / null disables the respective exit
    this.takeProfitPct = takeProfitPct != null ? takeProfitPct : 0.15;
    this.trailingStopPct = trailingStopPct != null ? trailingStopPct : 0.07;
    this.dailyStartValue = null;
    this.resetDailyAt = null;
  }

  async getDailyDrawdown(currentPortfolioValue) {
    if (!this.dailyStartValue || this.shouldResetDaily()) {
      const stored = await db.getConfig('daily_start_value');
      this.dailyStartValue = stored ? parseFloat(stored) : currentPortfolioValue;
      this.resetDailyAt = this.getTodayMidnight();
    }
    return (this.dailyStartValue - currentPortfolioValue) / this.dailyStartValue;
  }

  shouldResetDaily() {
    return !this.resetDailyAt || Date.now() > this.resetDailyAt;
  }

  getTodayMidnight() {
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  }

  async resetDailyIfNeeded(currentPortfolioValue) {
    if (this.shouldResetDaily()) {
      this.dailyStartValue = currentPortfolioValue;
      this.resetDailyAt = this.getTodayMidnight();
      await db.setConfig('daily_start_value', currentPortfolioValue);
      await db.recordRiskEvent({
        eventType: 'daily_reset',
        severity: 'info',
        message: `Daily risk reset. Portfolio value: $${currentPortfolioValue.toFixed(2)}`
      });
    }
  }

  async validate(decision, { cashBalance, portfolioValue, positions, currentPrice }) {
    const rejections = [];
    const warnings = [];

    await this.resetDailyIfNeeded(portfolioValue);

    if (decision.action === 'HOLD') {
      return { approved: true, rejections: [], warnings: [], adjustedQuantity: 0 };
    }

    // Check daily drawdown
    const drawdown = await this.getDailyDrawdown(portfolioValue);
    if (drawdown >= this.maxDailyDrawdownPct) {
      rejections.push(`Daily drawdown limit hit: ${(drawdown * 100).toFixed(2)}% >= ${(this.maxDailyDrawdownPct * 100).toFixed(0)}%`);
      await db.recordRiskEvent({
        eventType: 'drawdown_limit',
        symbol: decision.symbol,
        severity: 'critical',
        message: `Trade rejected: max daily drawdown ${(drawdown * 100).toFixed(2)}%`
      });
    }

    if (drawdown >= this.maxDailyDrawdownPct * 0.8) {
      warnings.push(`Approaching daily drawdown limit: ${(drawdown * 100).toFixed(2)}%`);
    }

    if (decision.action === 'BUY') {
      // Max open positions check
      if (positions.length >= this.maxOpenPositions && !positions.find(p => p.symbol === decision.symbol)) {
        rejections.push(`Max open positions reached: ${positions.length}/${this.maxOpenPositions}`);
      }

      // Max position size check
      const maxPositionValue = portfolioValue * this.maxPositionPct;
      const requestedValue = (decision.quantity || 1) * currentPrice;

      let adjustedQuantity = decision.quantity || 1;
      if (requestedValue > maxPositionValue) {
        adjustedQuantity = Math.floor(maxPositionValue / currentPrice);
        warnings.push(`Position size capped at ${(this.maxPositionPct * 100).toFixed(0)}% of portfolio ($${maxPositionValue.toFixed(2)})`);
      }

      // Cap re-entry size after a protective exit within the past 24 hours — prevents
      // doubling down on a position that was just stopped out.
      const lastExit = await db.getRecentProtectiveExit(decision.symbol);
      if (lastExit && lastExit.quantity) {
        const exitAge = Date.now() - new Date(lastExit.created_at.replace(' ', 'T') + 'Z').getTime();
        if (exitAge < 24 * 60 * 60 * 1000 && adjustedQuantity > lastExit.quantity) {
          adjustedQuantity = Math.floor(lastExit.quantity);
          warnings.push(`Re-entry capped at ${adjustedQuantity} shares (size of last stopped-out position)`);
        }
      }

      // Cash check
      const costBasis = adjustedQuantity * currentPrice;
      if (costBasis > cashBalance) {
        adjustedQuantity = Math.floor(cashBalance * 0.95 / currentPrice);
        if (adjustedQuantity <= 0) {
          rejections.push(`Insufficient cash: $${cashBalance.toFixed(2)} needed for 1 share at $${currentPrice.toFixed(2)}`);
        } else {
          warnings.push(`Quantity reduced to ${adjustedQuantity} due to cash balance`);
        }
      }

      if (rejections.length === 0) {
        await db.recordRiskEvent({
          eventType: 'trade_approved',
          symbol: decision.symbol,
          severity: 'info',
          message: `BUY ${adjustedQuantity} ${decision.symbol} @ $${currentPrice.toFixed(2)} approved`
        });
      }

      return { approved: rejections.length === 0, rejections, warnings, adjustedQuantity };
    }

    if (decision.action === 'SELL') {
      const position = positions.find(p => p.symbol === decision.symbol);
      if (!position || position.quantity <= 0) {
        rejections.push(`No position in ${decision.symbol} to sell`);
        return { approved: false, rejections, warnings, adjustedQuantity: 0 };
      }
      const qty = Math.min(decision.quantity || position.quantity, position.quantity);
      return { approved: rejections.length === 0, rejections, warnings, adjustedQuantity: qty };
    }

    return { approved: false, rejections: ['Unknown action'], warnings, adjustedQuantity: 0 };
  }

  // Evaluate every open position for an exit trigger.
  // Priority: hard stop-loss → take-profit → trailing-stop.
  checkExits(positions, currentPrices) {
    const exits = [];
    for (const pos of positions) {
      const price = currentPrices[pos.symbol];
      if (!price) continue;

      const avg = pos.avg_price;
      // Per-position stop (set at entry from AI stop or pct floor), fall back to flat pct
      const stop = pos.stop_loss && pos.stop_loss > 0 ? pos.stop_loss : avg * (1 - this.stopLossPct);
      const takeProfit = pos.take_profit && pos.take_profit > 0
        ? pos.take_profit
        : (this.takeProfitPct ? avg * (1 + this.takeProfitPct) : null);
      const high = Math.max(pos.highest_price || avg, price);

      let reason = null;
      if (price <= stop) {
        reason = 'stop-loss';
      } else if (takeProfit && price >= takeProfit) {
        reason = 'take-profit';
      } else if (this.trailingStopPct && high > avg && price <= high * (1 - this.trailingStopPct)) {
        // Only trail once the position is in profit, so we lock gains rather than widen risk
        reason = 'trailing-stop';
      }

      if (reason) {
        exits.push({
          symbol: pos.symbol,
          reason,
          quantity: pos.quantity,
          avgPrice: avg,
          currentPrice: price,
          pnlPct: (price - avg) / avg
        });
      }
    }
    return exits;
  }
  updateConfig(cfg) {
    if (cfg.maxPositionPct      != null) this.maxPositionPct      = cfg.maxPositionPct;
    if (cfg.stopLossPct         != null) this.stopLossPct         = cfg.stopLossPct;
    if (cfg.maxDailyDrawdownPct != null) this.maxDailyDrawdownPct = cfg.maxDailyDrawdownPct;
    if (cfg.maxOpenPositions    != null) this.maxOpenPositions    = cfg.maxOpenPositions;
    if (cfg.takeProfitPct       != null) this.takeProfitPct       = cfg.takeProfitPct;
    if (cfg.trailingStopPct     != null) this.trailingStopPct     = cfg.trailingStopPct;
  }
}

module.exports = RiskManager;
