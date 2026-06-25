const express = require('express');
const db = require('../db');
const { REGIME_WEIGHTS } = require('../agent/regime');

const router = express.Router();
const MIN_TRADES = 10;

router.get('/', async (req, res) => {
  try {
    const perfRows = await db.getAllStrategyPerf();
    const strategies = ['momentum', 'mean-reversion', 'breakout'];
    const regimes    = ['trending', 'ranging', 'volatile', 'neutral'];

    const weights = [];
    for (const regime of regimes) {
      for (const strategy of strategies) {
        const defaultWeight = REGIME_WEIGHTS[regime][strategy] ?? 1.0;
        const row = perfRows.find(r => r.strategy === strategy && r.regime === regime);
        weights.push({
          strategy,
          regime,
          defaultWeight,
          learnedWeight: row ? row.learned_weight : defaultWeight,
          tradeCount:    row ? row.trade_count    : 0,
          winCount:      row ? row.win_count       : 0,
          winRate:       row && row.trade_count > 0 ? parseFloat((row.win_count / row.trade_count).toFixed(4)) : null,
          totalPnl:      row ? row.total_pnl       : 0,
          isActive:      row ? row.trade_count >= MIN_TRADES : false,
          updatedAt:     row ? row.updated_at      : null
        });
      }
    }

    res.json({ weights });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
