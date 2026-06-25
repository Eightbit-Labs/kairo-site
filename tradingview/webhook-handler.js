const db = require('../db');

function createWebhookHandler({ secret, broadcaster, paperClient, currentPrices }) {
  return async function handleWebhook(req, res) {
    // Validate secret if configured
    if (secret) {
      const incoming = req.query.secret || req.headers['x-webhook-secret'];
      if (incoming !== secret) {
        return res.status(401).json({ error: 'Invalid webhook secret' });
      }
    }

    const payload = req.body;
    if (!payload) return res.status(400).json({ error: 'Empty payload' });

    // TradingView alert format (user-defined in Pine Script):
    // { "symbol": "NASDAQ:AAPL", "action": "buy|sell|close", "price": 185.5,
    //   "interval": "15", "strategy": "momentum", "message": "..." }
    const rawSymbol = payload.symbol || payload.ticker || '';
    const symbol = rawSymbol.includes(':') ? rawSymbol.split(':')[1] : rawSymbol.toUpperCase();
    const action = (payload.action || payload.side || '').toUpperCase();
    const price = parseFloat(payload.price || currentPrices[symbol] || 0);
    const strategy = payload.strategy || 'tradingview-alert';
    const message = payload.message || payload.comment || '';

    if (!symbol) return res.status(400).json({ error: 'Missing symbol' });

    console.log(`[TradingView Webhook] ${action} ${symbol} @ $${price} (${strategy})`);

    // Record as signal
    const mappedAction = action === 'BUY' || action === 'LONG' ? 'BUY'
      : action === 'SELL' || action === 'SHORT' || action === 'CLOSE' ? 'SELL'
      : 'HOLD';

    await db.recordSignal({
      symbol, strategy, action: mappedAction, strength: 0.8,
      price, indicators: { raw: payload }, actedOn: false, source: 'tradingview-webhook'
    });

    if (broadcaster) {
      broadcaster.broadcast({ type: 'webhook_signal', data: { symbol, action: mappedAction, price, strategy, message, timestamp: new Date().toISOString() } });
    }

    res.json({ received: true, symbol, action: mappedAction, price });
  };
}

module.exports = { createWebhookHandler };
