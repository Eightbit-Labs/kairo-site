const express = require('express');
const db = require('../db');

const router = express.Router();
let agentRef = null;

function setAgent(agent) {
  agentRef = agent;
}

function validateSymbol(sym) {
  if (!sym || typeof sym !== 'string') return null;
  const cleaned = sym.trim().toUpperCase().replace(/[^A-Z0-9.]/g, '');
  if (!cleaned || cleaned.length > 10) return null;
  return cleaned;
}

const DEFAULT_SYMBOLS = (process.env.SYMBOLS || 'AAPL,TSLA,NVDA,SPY,QQQ')
  .split(',').map(s => s.trim()).filter(Boolean);

router.get('/', async (req, res) => {
  try {
    const symbols = await db.getWatchlist(DEFAULT_SYMBOLS);
    const currentPrices = agentRef?.getStatus().currentPrices || {};
    res.json({ symbols, currentPrices });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const sym = validateSymbol(req.body?.symbol);
    if (!sym) return res.status(400).json({ error: 'Invalid symbol' });

    const symbols = await db.getWatchlist(DEFAULT_SYMBOLS);
    if (symbols.includes(sym)) return res.status(409).json({ error: `${sym} is already on the watchlist` });
    if (symbols.length >= 50) return res.status(400).json({ error: 'Watchlist limit is 50 symbols' });

    const updated = [...symbols, sym];
    await db.setWatchlist(updated);
    if (agentRef) agentRef.setSymbols(updated);

    res.json({ symbols: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:symbol', async (req, res) => {
  try {
    const sym = validateSymbol(req.params.symbol);
    if (!sym) return res.status(400).json({ error: 'Invalid symbol' });

    const symbols = await db.getWatchlist(DEFAULT_SYMBOLS);
    const updated = symbols.filter(s => s !== sym);
    if (updated.length === symbols.length) return res.status(404).json({ error: `${sym} not on watchlist` });
    if (updated.length === 0) return res.status(400).json({ error: 'Watchlist must have at least one symbol' });

    await db.setWatchlist(updated);
    if (agentRef) agentRef.setSymbols(updated);

    res.json({ symbols: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
module.exports.setAgent = setAgent;
