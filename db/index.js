const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const DB_PATH = process.env.TRADER_DB_PATH || path.join(__dirname, '..', 'data', 'trader.db');
const DB_DIR = path.dirname(DB_PATH);

let db = null;

function openDb() {
  if (db) return db;
  fs.mkdirSync(DB_DIR, { recursive: true });
  db = new sqlite3.Database(DB_PATH);
  db.configure('busyTimeout', 5000);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  return db;
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    openDb().run(sql, params, function(err) {
      if (err) { reject(err); return; }
      resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    openDb().get(sql, params, (err, row) => {
      if (err) { reject(err); return; }
      resolve(row || null);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    openDb().all(sql, params, (err, rows) => {
      if (err) { reject(err); return; }
      resolve(rows || []);
    });
  });
}

async function initialize() {
  await run(`CREATE TABLE IF NOT EXISTS trader_positions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol TEXT NOT NULL UNIQUE,
    quantity REAL NOT NULL DEFAULT 0,
    avg_price REAL NOT NULL DEFAULT 0,
    strategy TEXT,
    opened_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    metadata_json TEXT
  )`);

  await run(`CREATE TABLE IF NOT EXISTS trader_trades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol TEXT NOT NULL,
    action TEXT NOT NULL,
    quantity REAL NOT NULL,
    price REAL NOT NULL,
    total_value REAL NOT NULL,
    pnl REAL DEFAULT 0,
    strategy TEXT,
    confidence REAL DEFAULT 0,
    reasoning TEXT,
    key_signals_json TEXT,
    risks_json TEXT,
    stop_loss REAL,
    ai_raw_response TEXT,
    source TEXT DEFAULT 'agent',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS trader_signals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol TEXT NOT NULL,
    strategy TEXT NOT NULL,
    action TEXT NOT NULL,
    strength REAL NOT NULL,
    price REAL,
    indicators_json TEXT,
    acted_on INTEGER DEFAULT 0,
    source TEXT DEFAULT 'agent',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS trader_portfolio_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    total_value REAL NOT NULL,
    cash_balance REAL NOT NULL,
    invested_value REAL NOT NULL,
    position_count INTEGER NOT NULL DEFAULT 0,
    positions_json TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS trader_risk_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    symbol TEXT,
    severity TEXT NOT NULL DEFAULT 'info',
    message TEXT NOT NULL,
    metadata_json TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS trader_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS strategy_performance (
    strategy TEXT NOT NULL,
    regime TEXT NOT NULL,
    trade_count INTEGER NOT NULL DEFAULT 0,
    win_count INTEGER NOT NULL DEFAULT 0,
    total_pnl REAL NOT NULL DEFAULT 0.0,
    learned_weight REAL NOT NULL DEFAULT 1.0,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (strategy, regime)
  )`);

  await run(`CREATE INDEX IF NOT EXISTS idx_trades_symbol ON trader_trades(symbol, created_at DESC)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_signals_symbol ON trader_signals(symbol, created_at DESC)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_snapshots_time ON trader_portfolio_snapshots(created_at DESC)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_signals_symbol_strategy_time ON trader_signals(symbol, strategy, created_at DESC)`);

  // Migrations — add per-position exit-management columns to existing DBs
  await ensureColumn('trader_positions', 'stop_loss', 'REAL');
  await ensureColumn('trader_positions', 'take_profit', 'REAL');
  await ensureColumn('trader_positions', 'highest_price', 'REAL');
  await ensureColumn('trader_signals', 'regime', 'TEXT');
}

async function ensureColumn(table, column, columnDef) {
  const cols = await all(`PRAGMA table_info(${table})`);
  if (!cols.find(c => c.name === column)) {
    await run(`ALTER TABLE ${table} ADD COLUMN ${column} ${columnDef}`);
  }
}

async function getConfig(key) {
  const row = await get(`SELECT value FROM trader_config WHERE key = ?`, [key]);
  return row ? row.value : null;
}

async function setConfig(key, value) {
  await run(
    `INSERT INTO trader_config (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    [key, String(value)]
  );
}

async function getCashBalance(defaultCash) {
  const stored = await getConfig('cash_balance');
  return stored !== null ? parseFloat(stored) : defaultCash;
}

async function setCashBalance(amount) {
  await setConfig('cash_balance', amount);
}

async function getPosition(symbol) {
  return get(`SELECT * FROM trader_positions WHERE symbol = ?`, [symbol.toUpperCase()]);
}

async function getAllPositions() {
  return all(`SELECT * FROM trader_positions WHERE quantity > 0 ORDER BY opened_at DESC`);
}

async function upsertPosition({ symbol, quantity, avgPrice, strategy, metadata, stopLoss, takeProfit, highestPrice }) {
  const sym = symbol.toUpperCase();
  if (quantity <= 0) {
    await run(`DELETE FROM trader_positions WHERE symbol = ?`, [sym]);
    return;
  }
  await run(
    `INSERT INTO trader_positions (symbol, quantity, avg_price, strategy, stop_loss, take_profit, highest_price, opened_at, updated_at, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?)
     ON CONFLICT(symbol) DO UPDATE SET
       quantity = excluded.quantity,
       avg_price = excluded.avg_price,
       strategy = COALESCE(excluded.strategy, trader_positions.strategy),
       stop_loss = COALESCE(excluded.stop_loss, trader_positions.stop_loss),
       take_profit = COALESCE(excluded.take_profit, trader_positions.take_profit),
       highest_price = COALESCE(excluded.highest_price, trader_positions.highest_price),
       updated_at = CURRENT_TIMESTAMP,
       metadata_json = COALESCE(excluded.metadata_json, trader_positions.metadata_json)`,
    [sym, quantity, avgPrice, strategy || null,
     stopLoss ?? null, takeProfit ?? null, highestPrice ?? null,
     metadata ? JSON.stringify(metadata) : null]
  );
}

// Track the highest price seen since entry — used for trailing stops
async function updatePositionHigh(symbol, price) {
  await run(
    `UPDATE trader_positions SET highest_price = ?, updated_at = CURRENT_TIMESTAMP
     WHERE symbol = ? AND (highest_price IS NULL OR highest_price < ?)`,
    [price, symbol.toUpperCase(), price]
  );
}

// Most recent protective exit (stop-loss / trailing-stop) for cooldown and size-cap checks
async function getRecentProtectiveExit(symbol) {
  return get(
    `SELECT created_at, quantity FROM trader_trades
     WHERE symbol = ? AND source IN ('stop-loss', 'trailing-stop')
     ORDER BY created_at DESC LIMIT 1`,
    [symbol.toUpperCase()]
  );
}

async function recordTrade({ symbol, action, quantity, price, totalValue, pnl, strategy, confidence, reasoning, keySignals, risks, stopLoss, aiRawResponse, source }) {
  const result = await run(
    `INSERT INTO trader_trades (symbol, action, quantity, price, total_value, pnl, strategy, confidence, reasoning,
       key_signals_json, risks_json, stop_loss, ai_raw_response, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [symbol.toUpperCase(), action, quantity, price, totalValue, pnl || 0, strategy || null, confidence || 0,
     reasoning || null, keySignals ? JSON.stringify(keySignals) : null,
     risks ? JSON.stringify(risks) : null, stopLoss || null, aiRawResponse || null, source || 'agent']
  );
  return result.lastID;
}

async function recordSignal({ symbol, strategy, action, strength, price, indicators, actedOn, source, regime }) {
  const result = await run(
    `INSERT INTO trader_signals (symbol, strategy, action, strength, price, indicators_json, acted_on, source, regime)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [symbol.toUpperCase(), strategy, action, strength, price || null,
     indicators ? JSON.stringify(indicators) : null, actedOn ? 1 : 0, source || 'agent', regime || null]
  );
  return result.lastID;
}

async function snapshotPortfolio({ totalValue, cashBalance, investedValue, positions }) {
  await run(
    `INSERT INTO trader_portfolio_snapshots (total_value, cash_balance, invested_value, position_count, positions_json)
     VALUES (?, ?, ?, ?, ?)`,
    [totalValue, cashBalance, investedValue, positions.length, JSON.stringify(positions)]
  );
}

async function recordRiskEvent({ eventType, symbol, severity, message, metadata }) {
  await run(
    `INSERT INTO trader_risk_events (event_type, symbol, severity, message, metadata_json)
     VALUES (?, ?, ?, ?, ?)`,
    [eventType, symbol || null, severity || 'info', message, metadata ? JSON.stringify(metadata) : null]
  );
}

async function getTrades({ page = 1, limit = 50, symbol, strategy } = {}) {
  const clauses = [];
  const params = [];
  if (symbol) { clauses.push('symbol = ?'); params.push(symbol.toUpperCase()); }
  if (strategy) { clauses.push('strategy = ?'); params.push(strategy); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const offset = (page - 1) * limit;
  return all(
    `SELECT * FROM trader_trades ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
}

async function getSignals({ limit = 100, symbol } = {}) {
  const clauses = [];
  const params = [];
  if (symbol) { clauses.push('symbol = ?'); params.push(symbol.toUpperCase()); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return all(
    `SELECT * FROM trader_signals ${where} ORDER BY created_at DESC LIMIT ?`,
    [...params, limit]
  );
}

async function getPortfolioHistory({ limit = 500 } = {}) {
  return all(
    `SELECT * FROM trader_portfolio_snapshots ORDER BY created_at DESC LIMIT ?`,
    [limit]
  );
}

async function getRiskEvents({ limit = 50 } = {}) {
  return all(`SELECT * FROM trader_risk_events ORDER BY created_at DESC LIMIT ?`, [limit]);
}

async function getWatchlist(defaultSymbols = []) {
  const stored = await getConfig('watchlist');
  if (!stored) return defaultSymbols;
  return stored.split(',').map(s => s.trim()).filter(Boolean);
}

async function setWatchlist(symbols) {
  await setConfig('watchlist', symbols.map(s => s.toUpperCase().trim()).filter(Boolean).join(','));
}

async function getTradeStats() {
  const row = await get(`
    SELECT
      COUNT(*) as total_trades,
      SUM(CASE WHEN pnl > 0 THEN 1 ELSE 0 END) as winning_trades,
      SUM(pnl) as total_pnl,
      AVG(pnl) as avg_pnl,
      MAX(pnl) as best_trade,
      MIN(pnl) as worst_trade
    FROM trader_trades WHERE action = 'SELL'
  `);
  return row;
}

async function getStrategyStats() {
  return all(`
    SELECT
      strategy,
      COUNT(*) as total_signals,
      SUM(CASE WHEN acted_on = 1 THEN 1 ELSE 0 END) as acted_on_count
    FROM trader_signals
    GROUP BY strategy
  `);
}

async function upsertStrategyPerf({ strategy, regime, winDelta, pnl, newWeight }) {
  await run(`
    INSERT INTO strategy_performance (strategy, regime, trade_count, win_count, total_pnl, learned_weight, updated_at)
    VALUES (?, ?, 1, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(strategy, regime) DO UPDATE SET
      trade_count    = trade_count + 1,
      win_count      = win_count + excluded.win_count,
      total_pnl      = total_pnl + excluded.total_pnl,
      learned_weight = excluded.learned_weight,
      updated_at     = CURRENT_TIMESTAMP
  `, [strategy, regime, winDelta, pnl, newWeight]);
}

async function getStrategyPerf(strategy, regime) {
  return get(
    `SELECT * FROM strategy_performance WHERE strategy = ? AND regime = ?`,
    [strategy, regime]
  );
}

async function getAllStrategyPerf() {
  return all(`SELECT * FROM strategy_performance ORDER BY strategy, regime`);
}

async function getSignalsForAttribution(symbol, strategy, fromIso, toIso) {
  return all(`
    SELECT regime FROM trader_signals
    WHERE symbol = ? AND strategy = ?
      AND created_at >= ? AND created_at <= ?
      AND acted_on = 1
    ORDER BY created_at ASC
    LIMIT 1
  `, [symbol.toUpperCase(), strategy, fromIso, toIso]);
}

async function getLastBuyTrade(symbol) {
  return get(
    `SELECT created_at FROM trader_trades
     WHERE symbol = ? AND action = 'BUY'
     ORDER BY created_at DESC LIMIT 1`,
    [symbol.toUpperCase()]
  );
}

async function clearAllPositions() {
  await run(`DELETE FROM trader_positions`);
}

async function getAllTrades() {
  return all(
    `SELECT id, created_at, symbol, action, quantity, price, total_value, pnl,
            strategy, confidence, source
     FROM trader_trades ORDER BY created_at ASC`
  );
}

module.exports = {
  initialize,
  getConfig, setConfig,
  getWatchlist, setWatchlist,
  getCashBalance, setCashBalance,
  getPosition, getAllPositions, upsertPosition, updatePositionHigh, getRecentProtectiveExit,
  recordTrade, recordSignal, snapshotPortfolio, recordRiskEvent,
  getTrades, getSignals, getPortfolioHistory, getRiskEvents,
  getTradeStats, getStrategyStats,
  upsertStrategyPerf, getStrategyPerf, getAllStrategyPerf, getSignalsForAttribution, getLastBuyTrade,
  clearAllPositions, getAllTrades
};
