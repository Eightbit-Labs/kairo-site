const express = require('express');
const db = require('../db');
const broadcaster = require('../ws/broadcaster');

const router = express.Router();
let agentRef = null;

function setAgent(agent) { agentRef = agent; }

const pctEnv = (key, fallback) => {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const n = parseFloat(raw);
  return Number.isNaN(n) ? fallback : n;
};

const DEFAULTS = {
  min_confidence:         () => pctEnv('MIN_CONFIDENCE', 0.5),
  stop_loss_cooldown_min: () => parseInt(process.env.STOP_LOSS_COOLDOWN_MIN) || 60,
  enabled_strategies:     () => process.env.ENABLED_STRATEGIES || 'momentum,mean-reversion,breakout',
  max_position_pct:       () => parseFloat(process.env.MAX_POSITION_PCT) || 0.20,
  stop_loss_pct:          () => parseFloat(process.env.STOP_LOSS_PCT) || 0.05,
  max_daily_drawdown_pct: () => parseFloat(process.env.MAX_DAILY_DRAWDOWN_PCT) || 0.10,
  max_open_positions:     () => parseInt(process.env.MAX_OPEN_POSITIONS) || 5,
  take_profit_pct:        () => pctEnv('TAKE_PROFIT_PCT', 0.15),
  trailing_stop_pct:      () => pctEnv('TRAILING_STOP_PCT', 0.07),
};

async function readAllSettings() {
  const [minConf, cooldown, strategies, maxPos, stopLoss, drawdown, maxPositions, takeProfit, trailing] =
    await Promise.all(Object.keys(DEFAULTS).map(k => db.getConfig(k)));

  return {
    min_confidence:         minConf         !== null ? parseFloat(minConf)         : DEFAULTS.min_confidence(),
    stop_loss_cooldown_min: cooldown        !== null ? parseInt(cooldown)          : DEFAULTS.stop_loss_cooldown_min(),
    enabled_strategies:     strategies      !== null ? strategies                  : DEFAULTS.enabled_strategies(),
    max_position_pct:       maxPos          !== null ? parseFloat(maxPos)          : DEFAULTS.max_position_pct(),
    stop_loss_pct:          stopLoss        !== null ? parseFloat(stopLoss)        : DEFAULTS.stop_loss_pct(),
    max_daily_drawdown_pct: drawdown        !== null ? parseFloat(drawdown)        : DEFAULTS.max_daily_drawdown_pct(),
    max_open_positions:     maxPositions    !== null ? parseInt(maxPositions)      : DEFAULTS.max_open_positions(),
    take_profit_pct:        takeProfit      !== null ? parseFloat(takeProfit)      : DEFAULTS.take_profit_pct(),
    trailing_stop_pct:      trailing        !== null ? parseFloat(trailing)        : DEFAULTS.trailing_stop_pct(),
    starting_cash:          parseFloat(process.env.STARTING_CASH) || 10000,
  };
}

const VALID_STRATEGIES = new Set(['momentum', 'mean-reversion', 'breakout']);

function validateSettings(body) {
  const errors = [];
  const clean = {};

  const pct = (key, min, max) => {
    if (key in body) {
      const v = parseFloat(body[key]);
      if (isNaN(v) || v < min || v > max) errors.push(`${key} must be between ${min} and ${max}`);
      else clean[key] = v;
    }
  };
  const int = (key, min, max) => {
    if (key in body) {
      const v = parseInt(body[key]);
      if (isNaN(v) || v < min || v > max) errors.push(`${key} must be an integer between ${min} and ${max}`);
      else clean[key] = v;
    }
  };

  pct('min_confidence', 0, 0.99);
  int('stop_loss_cooldown_min', 0, 1440);
  pct('max_position_pct', 0.01, 1.0);
  pct('stop_loss_pct', 0.001, 0.5);
  pct('max_daily_drawdown_pct', 0.01, 1.0);
  int('max_open_positions', 1, 50);
  pct('take_profit_pct', 0, 5.0);
  pct('trailing_stop_pct', 0, 1.0);

  if ('enabled_strategies' in body) {
    const strats = String(body.enabled_strategies).split(',').map(s => s.trim()).filter(Boolean);
    if (!strats.length) errors.push('enabled_strategies must include at least one strategy');
    else if (strats.some(s => !VALID_STRATEGIES.has(s))) errors.push('enabled_strategies contains unknown strategy names');
    else clean.enabled_strategies = strats.join(',');
  }

  return { errors, clean };
}

router.get('/', async (req, res) => {
  try {
    res.json(await readAllSettings());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/', async (req, res) => {
  try {
    const { errors, clean } = validateSettings(req.body || {});
    if (errors.length) return res.status(400).json({ error: errors.join('; ') });
    if (!Object.keys(clean).length) return res.status(400).json({ error: 'No valid settings provided' });

    await Promise.all(Object.entries(clean).map(([k, v]) => db.setConfig(k, v)));

    if (agentRef) {
      const riskParams = {};
      if ('max_position_pct'       in clean) riskParams.maxPositionPct      = clean.max_position_pct;
      if ('stop_loss_pct'          in clean) riskParams.stopLossPct         = clean.stop_loss_pct;
      if ('max_daily_drawdown_pct' in clean) riskParams.maxDailyDrawdownPct = clean.max_daily_drawdown_pct;
      if ('max_open_positions'     in clean) riskParams.maxOpenPositions    = clean.max_open_positions;
      if ('take_profit_pct'        in clean) riskParams.takeProfitPct       = clean.take_profit_pct;
      if ('trailing_stop_pct'      in clean) riskParams.trailingStopPct     = clean.trailing_stop_pct;

      const agentCfg = {};
      if ('min_confidence'         in clean) agentCfg.minConfidence      = clean.min_confidence;
      if ('stop_loss_cooldown_min' in clean) agentCfg.stopLossCooldownMs = clean.stop_loss_cooldown_min * 60 * 1000;
      if ('enabled_strategies'     in clean) agentCfg.enabledStrategies  = clean.enabled_strategies.split(',').map(s => s.trim());
      if (Object.keys(riskParams).length)    agentCfg.riskParams         = riskParams;

      if (Object.keys(agentCfg).length) agentRef.updateConfig(agentCfg);
    }

    res.json(await readAllSettings());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/reset-portfolio', async (req, res) => {
  try {
    if (!req.body?.confirm) return res.status(400).json({ error: 'Must send { confirm: true } to reset' });

    const startingCash = parseFloat(req.body.startingCash) || (parseFloat(process.env.STARTING_CASH) || 10000);
    await db.clearAllPositions();
    await db.setCashBalance(startingCash);
    await db.snapshotPortfolio({ totalValue: startingCash, cashBalance: startingCash, investedValue: 0, positions: [] });
    await db.recordRiskEvent({
      eventType: 'portfolio_reset',
      severity: 'warning',
      message: `Portfolio reset. Cash restored to $${startingCash.toFixed(2)}`
    });

    broadcaster.broadcast({
      type: 'portfolio_update',
      data: { totalValue: startingCash, cashBalance: startingCash, investedValue: 0, positions: [] }
    });

    res.json({ ok: true, cashBalance: startingCash });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/export/trades', async (req, res) => {
  try {
    const trades = await db.getAllTrades();
    const cols = ['id', 'created_at', 'symbol', 'action', 'quantity', 'price', 'total_value', 'pnl', 'strategy', 'confidence', 'source'];
    const escape = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [cols.join(','), ...trades.map(t => cols.map(c => escape(t[c])).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="trades.csv"');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
module.exports.setAgent = setAgent;
