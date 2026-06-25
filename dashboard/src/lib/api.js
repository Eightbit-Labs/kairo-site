const BASE = '/api';

async function request(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

export const api = {
  getTrades: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/trades?${qs}`);
  },
  getTradeStats: () => request('/trades/stats'),
  getPositions: () => request('/positions'),
  getSignals: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/signals?${qs}`);
  },
  getAgentStatus: () => request('/agent/status'),
  getPortfolioHistory: (limit = 500) => request(`/agent/portfolio?limit=${limit}`),
  getRiskEvents: (limit = 50) => request(`/agent/risk-events?limit=${limit}`),
  controlAgent: (action) => request('/agent/control', { method: 'POST', body: JSON.stringify({ action }) }),
  getWatchlist: () => request('/watchlist'),
  addSymbol: (symbol) => request('/watchlist', { method: 'POST', body: JSON.stringify({ symbol }) }),
  removeSymbol: (symbol) => request(`/watchlist/${encodeURIComponent(symbol)}`, { method: 'DELETE' }),
  getWeights: () => request('/weights'),
  getSettings: () => request('/settings'),
  updateSettings: (data) => request('/settings', { method: 'PUT', body: JSON.stringify(data) }),
  resetPortfolio: (startingCash) => request('/settings/reset-portfolio', {
    method: 'POST',
    body: JSON.stringify({ confirm: true, ...(startingCash != null ? { startingCash } : {}) })
  }),
  exportTrades: async () => {
    const res = await fetch(`${BASE}/settings/export/trades`);
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'trades.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
};
