const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 100, 500);
    const symbol = req.query.symbol;
    const signals = await db.getSignals({ limit, symbol });
    const parsed = signals.map(s => ({
      ...s,
      indicators: s.indicators_json ? JSON.parse(s.indicators_json) : null
    }));
    res.json({ signals: parsed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
