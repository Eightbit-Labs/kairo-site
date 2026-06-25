const { WebSocketServer } = require('ws');

class Broadcaster {
  constructor() {
    this.wss = null;
    this.clients = new Set();
  }

  attach(server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (ws) => {
      this.clients.add(ws);
      ws.on('close', () => this.clients.delete(ws));
      ws.on('error', () => this.clients.delete(ws));
    });
    console.log('[Broadcaster] WebSocket server attached at /ws');
  }

  broadcast(message) {
    const json = JSON.stringify({ ...message, ts: Date.now() });
    for (const client of this.clients) {
      if (client.readyState === 1) {
        client.send(json);
      }
    }
  }
}

module.exports = new Broadcaster();
