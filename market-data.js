const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'application/json'
};

async function fetchChart(symbol, range = '3mo', interval = '1d') {
  const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${symbol}`);
  const data = await res.json();
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`No chart data for ${symbol}`);
  return result;
}

async function getQuote(symbol) {
  const result = await fetchChart(symbol, '5d', '1d');
  const meta = result.meta || {};
  return {
    symbol,
    regularMarketPrice: meta.regularMarketPrice,
    regularMarketVolume: meta.regularMarketVolume,
    regularMarketChangePercent: meta.regularMarketChangePercent,
    averageDailyVolume10Day: meta.averageDailyVolume10Day,
    fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: meta.fiftyTwoWeekLow
  };
}

async function getHistorical(symbol, days = 90) {
  const range = days <= 30 ? '1mo' : days <= 60 ? '2mo' : days <= 90 ? '3mo' : '6mo';
  const result = await fetchChart(symbol, range, '1d');
  const timestamps = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};

  return timestamps.map((ts, i) => ({
    date: new Date(ts * 1000),
    open: q.open?.[i],
    high: q.high?.[i],
    low: q.low?.[i],
    close: q.close?.[i],
    volume: q.volume?.[i]
  })).filter(c => c.close != null && c.high != null && c.low != null);
}

async function getNews(symbol, count = 6) {
  const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&newsCount=${count}&enableFuzzyQuery=false&lang=en-US`;
  try {
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.news || []).slice(0, count).map(n => ({
      title: n.title,
      publisher: n.publisher,
      publishedAt: n.providerPublishTime ? new Date(n.providerPublishTime * 1000).toISOString() : null
    }));
  } catch {
    return [];
  }
}

async function getHistoricalWeekly(symbol, weeks = 52) {
  const result = await fetchChart(symbol, '1y', '1wk');
  const timestamps = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};

  return timestamps.map((ts, i) => ({
    date: new Date(ts * 1000),
    open: q.open?.[i],
    high: q.high?.[i],
    low: q.low?.[i],
    close: q.close?.[i],
    volume: q.volume?.[i]
  })).filter(c => c.close != null && c.high != null && c.low != null).slice(-weeks);
}

async function getOptionsFlow(symbol) {
  const url = `https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(symbol)}`;
  try {
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) return null;
    const data = await res.json();
    const chain = data?.optionChain?.result?.[0]?.options?.[0];
    if (!chain) return null;

    const callVol = (chain.calls || []).reduce((s, c) => s + (c.volume || 0), 0);
    const putVol  = (chain.puts  || []).reduce((s, c) => s + (c.volume || 0), 0);
    if (callVol === 0) return null;

    const pcRatio = putVol / callVol;
    return { pcRatio: parseFloat(pcRatio.toFixed(3)), callVolume: callVol, putVolume: putVol };
  } catch {
    return null;
  }
}

module.exports = { getQuote, getHistorical, getHistoricalWeekly, getOptionsFlow, getNews };
