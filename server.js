require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const db = require('./db');
const broadcaster = require('./ws/broadcaster');
const tradesRoute = require('./routes/trades');
const positionsRoute = require('./routes/positions');
const signalsRoute = require('./routes/signals');
const controlRoute = require('./routes/control');
const watchlistRoute = require('./routes/watchlist');
const weightsRoute = require('./routes/weights');
const settingsRoute = require('./routes/settings');
const { createWebhookHandler } = require('./tradingview/webhook-handler');

const PORT = parseInt(process.env.PORT) || 3002;

async function main() {
  await db.initialize();

  const app = express();

  app.use(cors({ origin: '*' }));
  app.use(express.json());

  app.use('/api/trades', tradesRoute);
  app.use('/api/positions', positionsRoute);
  app.use('/api/signals', signalsRoute);
  app.use('/api/agent', controlRoute);
  app.use('/api/watchlist', watchlistRoute);
  app.use('/api/weights', weightsRoute);
  app.use('/api/settings', settingsRoute);

  app.post('/api/webhook/tradingview', createWebhookHandler({
    secret: process.env.TRADINGVIEW_WEBHOOK_SECRET || null,
    broadcaster
  }));

  app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

  const server = http.createServer(app);
  broadcaster.attach(server);

  server.listen(PORT, () => {
    console.log(`[HermesTrader Server] Running on http://localhost:${PORT}`);
    console.log(`[HermesTrader Server] WebSocket at ws://localhost:${PORT}/ws`);
  });

  // Start the trading agent in-process so it shares this broadcaster instance.
  // When agent.js runs as a separate process it gets its own broadcaster singleton
  // (no WebSocket server attached) and all broadcasts are silently dropped.
  if (process.env.ENABLE_AGENT !== 'false') {
    require('./agent');
  }
}

main().catch(err => {
  console.error('[HermesTrader Server] Fatal error:', err);
  process.exit(1);
});
