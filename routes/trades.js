const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 50, 200);
    const symbol = req.query.symbol;
    const strategy = req.query.strategy;

    const trades = await db.getTrades({ page, limit, symbol, strategy });
    const stats = await db.getTradeStats();

    const parsed = trades.map(t => ({
      ...t,
      key_signals: t.key_signals_json ? JSON.parse(t.key_signals_json) : [],
      risks: t.risks_json ? JSON.parse(t.risks_json) : []
    }));

    res.json({ trades: parsed, stats, page, limit });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const stats = await db.getTradeStats();
    const stratStats = await db.getStrategyStats();
    res.json({ overall: stats, byStrategy: stratStats });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
