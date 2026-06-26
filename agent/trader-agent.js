const { createHermesAgent } = require('../shared/hermes-agent');
const { callChatCompletion } = require('../shared/hermes-ai');
const { runStrategies, aggregateSignals, computeMultiTfAdjustment, computeOptionsAdjustment } = require('./strategies');
const { detectRegime } = require('./regime');
const { attributeCompletedTrade } = require('./weight-learner');
const RiskManager = require('./risk-manager');
const PaperClient = require('../tradingview/paper-client');
const db = require('../db');
const { getQuote, getHistorical, getHistoricalWeekly, getOptionsFlow, getNews } = require('../market-data');

const PERSONA = `You are Hermes Trader, an autonomous paper stock trading agent. You analyze market data and technical indicators to make informed trading decisions. You are disciplined, risk-aware, and explain your reasoning in detail. You always respond with valid JSON.`;

const EXTRA_INSTRUCTIONS = `
Use the provided market data, technical indicators, and strategy signals to decide whether to BUY, SELL, or HOLD.
Consider the current portfolio context and risk parameters.
Your response MUST be valid JSON with no markdown — just the raw JSON object.
Think step-by-step about the trade before committing to an action.

You are an ACTIVE trader, not a spectator. A trader who only ever HOLDs is failing at the job.
HOLD is the correct answer ONLY when the evidence is genuinely mixed or contradictory — not as a
default to avoid being wrong. When two or more indicators align in the same direction, that IS the
evidence: commit to BUY or SELL and let your confidence reflect that alignment honestly. Markets
move; sitting out a clearly-supported setup is itself a mistake. Be decisive when the evidence is
there, and only fall back to HOLD when it genuinely is not.
`.trim();

function isMarketOpen() {
  const now = new Date();
  const ny = new Date(now.toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const day = ny.getDay();
  const hour = ny.getHours();
  const min = ny.getMinutes();
  const minuteOfDay = hour * 60 + min;
  if (day === 0 || day === 6) return false;
  return minuteOfDay >= 240 && minuteOfDay < 1200; // 4:00 AM - 8:00 PM (pre + regular + post market)
}

function buildTradingPrompt({ symbol, quote, candles, strategyResults, aggregate, portfolio, riskParams, news, regimeInfo, multiTf, optionsFlow }) {
  const price = quote.regularMarketPrice || candles[candles.length - 1]?.close || 0;
  const change = quote.regularMarketChangePercent || 0;
  const volume = quote.regularMarketVolume || candles[candles.length - 1]?.volume || 0;
  const avgVol = quote.averageDailyVolume10Day || volume;

  const stratLines = strategyResults.map(s =>
    `  - ${s.strategy.toUpperCase()}: ${s.action} (score: ${s.score.toFixed(2)}) — ${s.signals.slice(0, 3).join('; ')}`
  ).join('\n');

  const positionInSymbol = portfolio.positions.find(p => p.symbol === symbol);
  const positionLine = positionInSymbol
    ? `  - Open: ${positionInSymbol.quantity} shares @ $${positionInSymbol.avg_price.toFixed(2)} avg (unrealized: $${((price - positionInSymbol.avg_price) * positionInSymbol.quantity).toFixed(2)})`
    : '  - No open position';

  const openPositions = portfolio.positions.map(p =>
    `  - ${p.symbol}: ${p.quantity} shares @ $${p.avg_price.toFixed(2)}`
  ).join('\n') || '  None';

  const regimeLine = regimeInfo
    ? `Regime: ${regimeInfo.regime.toUpperCase()} (ADX: ${regimeInfo.adx ?? 'n/a'}, HV: ${regimeInfo.volatility ?? 'n/a'}%) — weights: ${JSON.stringify(regimeInfo.weights)}`
    : 'Regime: unknown';

  const multiTfLine = multiTf
    ? `Weekly timeframe: ${multiTf.weeklyAction} (score: ${multiTf.weeklyScore}) → score adjustment: ${multiTf.adjustment >= 0 ? '+' : ''}${multiTf.adjustment}`
    : 'Weekly timeframe: unavailable';

  const optionsLine = optionsFlow
    ? `Options P/C ratio: ${optionsFlow.pcRatio} (calls: ${optionsFlow.callVolume?.toLocaleString()}, puts: ${optionsFlow.putVolume?.toLocaleString()}) → sentiment: ${optionsFlow.signal}, score adjustment: ${optionsFlow.adjustment >= 0 ? '+' : ''}${optionsFlow.adjustment}`
    : 'Options flow: unavailable';

  return `
Analyze this trading opportunity and respond with your decision as JSON.

=== MARKET SNAPSHOT: ${symbol} ===
Time: ${new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })} ET
Price: $${price.toFixed(2)}
Change: ${change >= 0 ? '+' : ''}${change.toFixed(2)}%
Volume: ${(volume / 1e6).toFixed(2)}M (10-day avg: ${(avgVol / 1e6).toFixed(2)}M)
52W High: $${(quote.fiftyTwoWeekHigh || price).toFixed(2)} | 52W Low: $${(quote.fiftyTwoWeekLow || price).toFixed(2)}

=== MARKET REGIME & SIGNAL QUALITY ===
${regimeLine}
${multiTfLine}
${optionsLine}

=== STRATEGY SIGNALS ===
Aggregate: ${aggregate.action} (score: ${aggregate.score.toFixed(2)}, base: ${aggregate.baseScore?.toFixed(2) ?? aggregate.score.toFixed(2)}, consensus: ${(aggregate.consensus * 100).toFixed(0)}%)
${stratLines}

=== PORTFOLIO ===
Total Value: $${portfolio.totalValue.toFixed(2)}
Cash: $${portfolio.cashBalance.toFixed(2)}
Invested: $${portfolio.investedValue.toFixed(2)}
${symbol} position:
${positionLine}
All positions:
${openPositions}

=== RISK PARAMETERS ===
Max position: ${(riskParams.maxPositionPct * 100).toFixed(0)}% of portfolio ($${(portfolio.totalValue * riskParams.maxPositionPct).toFixed(2)})
Stop loss: ${(riskParams.stopLossPct * 100).toFixed(0)}%
Max open positions: ${riskParams.maxOpenPositions}
Max daily drawdown: ${(riskParams.maxDailyDrawdownPct * 100).toFixed(0)}%
Your confidence score should reflect the strength of the evidence, calibrated as follows:
- 0.70–0.90: Strong multi-indicator alignment (e.g. MACD, RSI, trend, and a strategy signal all pointing the same way). Act.
- 0.50–0.70: A clear primary signal with at least one confirming indicator. Act — this is a normal, tradeable setup, not a maybe.
- 0.35–0.50: A directional lean with thin confirmation. Acceptable to act on if the strategy signals corroborate it.
- Below 0.35: Genuinely conflicting or absent evidence. HOLD.
Two or more aligned indicators should land you at 0.55+, not in the timid 0.30s. Do NOT systematically underreport confidence to avoid committing — chronic under-confidence that produces endless HOLDs is a calibration failure, not caution. When the strategy signals agree with your read, that corroboration should RAISE your confidence, not be ignored.

=== RECENT NEWS: ${symbol} ===
${news && news.length > 0
  ? news.map(n => {
      const age = n.publishedAt ? Math.round((Date.now() - new Date(n.publishedAt).getTime()) / 3600000) : null;
      const ageStr = age != null ? (age < 24 ? `${age}h ago` : `${Math.round(age / 24)}d ago`) : '';
      return `- [${ageStr}] ${n.title} (${n.publisher})`;
    }).join('\n')
  : '- No recent news found'}

=== RESPONSE FORMAT ===
Respond with ONLY this JSON (no markdown, no explanation outside the JSON):
{
  "action": "BUY" | "SELL" | "HOLD",
  "symbol": "${symbol}",
  "quantity": <integer number of shares>,
  "strategy": "momentum" | "mean-reversion" | "breakout" | "mixed",
  "confidence": <0.0 to 1.0>,
  "reasoning": "<detailed chain of thought — what you observed, why you chose this action, what you're uncertain about>",
  "key_signals": ["<signal 1>", "<signal 2>", ...],
  "risks": ["<risk 1>", "<risk 2>", ...],
  "stop_loss": <price as number | null>
}
`.trim();
}

function parseDecision(aiResponse, symbol) {
  const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON found in AI response');

  let decision;
  try {
    decision = JSON.parse(jsonMatch[0]);
  } catch {
    throw new Error(`Invalid JSON in AI response: ${jsonMatch[0].slice(0, 200)}`);
  }

  const action = (decision.action || 'HOLD').toUpperCase();
  if (!['BUY', 'SELL', 'HOLD'].includes(action)) {
    throw new Error(`Invalid action: ${decision.action}`);
  }

  return {
    action,
    symbol: (decision.symbol || symbol).toUpperCase(),
    quantity: Math.max(0, Math.floor(parseFloat(decision.quantity) || 0)),
    strategy: decision.strategy || 'mixed',
    confidence: Math.max(0, Math.min(1, parseFloat(decision.confidence) || 0)),
    reasoning: String(decision.reasoning || ''),
    keySignals: Array.isArray(decision.key_signals) ? decision.key_signals : [],
    risks: Array.isArray(decision.risks) ? decision.risks : [],
    stopLoss: decision.stop_loss ? parseFloat(decision.stop_loss) : null
  };
}

class TraderAgent {
  constructor({ symbols, enabledStrategies, riskParams, startingCash, apiKey, model, broadcaster, minConfidence, minExitConfidence, stopLossCooldownMs }) {
    this.symbols = symbols || ['AAPL', 'TSLA', 'NVDA', 'SPY', 'QQQ'];
    this.enabledStrategies = enabledStrategies || ['momentum', 'mean-reversion', 'breakout'];
    this.riskParams = riskParams || {};
    this.startingCash = startingCash || 10000;
    this.apiKey = apiKey;
    this.model = model;
    this.broadcaster = broadcaster;
    // Minimum AI confidence required to act on a BUY/SELL (else reconsider, then HOLD)
    this.minConfidence = minConfidence != null ? minConfidence : 0.5;
    // Lower bar for exits — closing a position risks less than entering one
    this.minExitConfidence = (minExitConfidence != null && !isNaN(minExitConfidence)) ? minExitConfidence : 0.30;
    // Block re-entry into a symbol for this long after a protective exit (whipsaw guard)
    this.stopLossCooldownMs = stopLossCooldownMs != null ? stopLossCooldownMs : 60 * 60 * 1000;
    this.status = 'stopped';
    this.lastCycleAt = null;
    this.nextCycleAt = null;
    this.currentPrices = {};
    this.cycleCount = 0;
    this.lastRegimeBySymbol = {};

    this.hermes = createHermesAgent({
      botName: 'hermes-trader',
      persona: PERSONA,
      extraInstructions: EXTRA_INSTRUCTIONS
    });

    this.riskManager = new RiskManager({
      ...riskParams, startingCash
    });

    this.paperClient = new PaperClient({ startingCash });
  }

  async start() {
    await this.hermes.start();
    await db.initialize();
    // Prefer DB-persisted watchlist over env symbols
    const stored = await db.getWatchlist(this.symbols);
    if (stored.length) this.symbols = stored;
    this.status = 'running';

    // Validate minConfidence at startup — NaN or 0 silently disables the gate
    if (!this.minConfidence || isNaN(this.minConfidence)) {
      console.warn(`[HermesTrader] WARNING: minConfidence is ${this.minConfidence} — defaulting to 0.5`);
      this.minConfidence = 0.5;
    }
    console.log(`[HermesTrader] Confidence gate ACTIVE: minimum ${(this.minConfidence * 100).toFixed(0)}% required to act on a BUY/SELL`);

    // Backfill stop/TP for positions created before those columns existed (ensureColumn migration adds
    // the columns as NULL — they stay NULL unless a new buy happens to set them).
    await this.repairPositionExitLevels();

    // Populate current prices immediately so the dashboard shows data before the first full cycle.
    await this.warmPrices();

    console.log('[HermesTrader] Started. Watching:', this.symbols.join(', '));
    await this.runCycle();
  }

  // Fetch only quotes (no full analysis) for all watched symbols — cheap and market-hours agnostic.
  async warmPrices() {
    await Promise.all(this.symbols.map(async (symbol) => {
      try {
        const quote = await getQuote(symbol);
        if (quote?.regularMarketPrice) this.currentPrices[symbol] = quote.regularMarketPrice;
      } catch {}
    }));
  }

  // Positions opened before stop_loss / take_profit columns existed have NULL for those fields.
  // Recalculate them from avg_price + configured risk percentages so the dashboard can display them.
  async repairPositionExitLevels() {
    const positions = await db.getAllPositions();
    const needsRepair = positions.filter(p => p.stop_loss == null || p.take_profit == null);
    if (!needsRepair.length) return;
    console.log(`[HermesTrader] Backfilling exit levels for ${needsRepair.length} position(s)...`);
    const { stopLossPct, takeProfitPct } = this.riskParams;
    for (const pos of needsRepair) {
      await db.upsertPosition({
        symbol: pos.symbol, quantity: pos.quantity, avgPrice: pos.avg_price, strategy: pos.strategy,
        stopLoss:   pos.stop_loss   ?? (pos.avg_price * (1 - (stopLossPct   || 0.05))),
        takeProfit: pos.take_profit ?? (takeProfitPct  ? pos.avg_price * (1 + takeProfitPct)  : null),
        highestPrice: pos.highest_price ?? pos.avg_price
      });
    }
  }

  setSymbols(symbols) {
    this.symbols = symbols;
    console.log('[HermesTrader] Watchlist updated:', symbols.join(', '));
  }

  updateConfig(cfg) {
    if (cfg.minConfidence      != null) this.minConfidence      = cfg.minConfidence;
    if (cfg.stopLossCooldownMs != null) this.stopLossCooldownMs = cfg.stopLossCooldownMs;
    if (cfg.enabledStrategies  != null) this.enabledStrategies  = cfg.enabledStrategies;
    if (cfg.riskParams         != null) {
      this.riskParams = { ...this.riskParams, ...cfg.riskParams };
      this.riskManager.updateConfig(cfg.riskParams);
    }
    console.log('[HermesTrader] Config updated:', Object.keys(cfg).join(', '));
  }

  async runCycle({ force = false } = {}) {
    if (this.status === 'paused') {
      console.log('[HermesTrader] Paused — skipping cycle');
      return;
    }

    this.status = 'running';
    this.cycleCount++;
    this.lastCycleAt = new Date().toISOString();
    const cycleTimeDisplay = new Date().toLocaleString('en-US', { timeZone: 'America/Chicago', hour12: true });
    console.log(`\n[HermesTrader] Cycle #${this.cycleCount} at ${cycleTimeDisplay} CT${force ? ' (forced)' : ''}`);

    if (!force && !isMarketOpen()) {
      console.log('[HermesTrader] Market closed — skipping trade cycle');
      await this.warmPrices();
      if (this.broadcaster) {
        this.broadcaster.broadcast({ type: 'status', data: { status: 'idle', reason: 'market_closed', lastCycleAt: this.lastCycleAt } });
      }
      return;
    }

    const symbolDelay = parseInt(process.env.SYMBOL_DELAY_MS, 10) || 8000;
    for (const symbol of this.symbols) {
      try {
        await this.analyzeSymbol(symbol);
        await new Promise(r => setTimeout(r, symbolDelay));
      } catch (err) {
        console.error(`[HermesTrader] Error analyzing ${symbol}:`, err.message);
      }
    }

    // Manage exits — stop-loss, take-profit, trailing-stop
    await this.manageExits();

    // Snapshot portfolio
    const portfolio = await this.paperClient.getPortfolioValue(this.currentPrices);
    await db.snapshotPortfolio(portfolio);

    if (this.broadcaster) {
      this.broadcaster.broadcast({ type: 'portfolio_update', data: portfolio });
    }
  }

  async analyzeSymbol(symbol) {
    console.log(`[HermesTrader] Analyzing ${symbol}...`);

    let quote, candles, weeklyCandles, optionsData, news;
    try {
      [quote, candles, weeklyCandles, optionsData, news] = await Promise.all([
        getQuote(symbol),
        getHistorical(symbol, 90),
        getHistoricalWeekly(symbol).catch(() => []),
        getOptionsFlow(symbol).catch(() => null),
        getNews(symbol, 6)
      ]);
    } catch (err) {
      console.error(`[HermesTrader] Failed to fetch data for ${symbol}:`, err.message);
      return;
    }
    if (news.length) console.log(`[HermesTrader] ${symbol}: ${news.length} news items fetched`);

    if (!candles || candles.length < 30) {
      console.log(`[HermesTrader] Insufficient candle data for ${symbol}`);
      return;
    }

    const currentPrice = quote.regularMarketPrice || candles[candles.length - 1].close;
    this.currentPrices[symbol] = currentPrice;

    // Inject today's intraday candle so strategies see today's price movement.
    // getHistorical() returns closed daily candles — during market hours the most
    // recent candle is yesterday. Appending a live candle from the quote keeps
    // RSI/MACD/BB current rather than stale until tomorrow's close.
    {
      const todayDate = new Date().toISOString().slice(0, 10);
      const lastCandleDate = (candles[candles.length - 1]?.date ?? '').toString().slice(0, 10);
      if (lastCandleDate < todayDate && quote.regularMarketPrice) {
        const prev = candles[candles.length - 1];
        candles = [...candles, {
          date:   new Date(),
          open:   quote.regularMarketOpen    ?? prev.close,
          high:   quote.regularMarketDayHigh ?? quote.regularMarketPrice,
          low:    quote.regularMarketDayLow  ?? quote.regularMarketPrice,
          close:  quote.regularMarketPrice,
          volume: quote.regularMarketVolume  ?? prev.volume
        }];
      }
    }

    // Regime detection + signal quality layer
    const regimeInfo = await detectRegime(candles);
    this.lastRegimeBySymbol[symbol] = regimeInfo;
    const strategyResults = runStrategies(candles, this.enabledStrategies);
    const multiTf = computeMultiTfAdjustment(
      strategyResults.reduce((s, r) => s + r.score, 0) / (strategyResults.length || 1),
      weeklyCandles,
      this.enabledStrategies
    );
    const optionsAdj = computeOptionsAdjustment(optionsData?.pcRatio ?? null);
    const optionsFlow = optionsData ? { ...optionsData, ...optionsAdj } : null;

    const aggregate = aggregateSignals(strategyResults, {
      regime: regimeInfo.regime,
      regimeWeights: regimeInfo.weights,
      multiTf,
      optionsAdj
    });

    console.log(`[HermesTrader] ${symbol}: regime=${regimeInfo.regime} adx=${regimeInfo.adx} | weekly=${multiTf.weeklyAction}(${multiTf.adjustment >= 0 ? '+' : ''}${multiTf.adjustment}) | options=${optionsFlow?.signal ?? 'n/a'}(${optionsAdj.adjustment >= 0 ? '+' : ''}${optionsAdj.adjustment}) | final=${aggregate.action}(${aggregate.score})`);

    // Record all signals
    for (const s of strategyResults) {
      await db.recordSignal({
        symbol, strategy: s.strategy, action: s.action,
        strength: Math.abs(s.score), price: currentPrice,
        indicators: s.indicators, actedOn: aggregate.action !== 'HOLD',
        source: 'agent', regime: regimeInfo.regime
      });
    }

    if (this.broadcaster) {
      this.broadcaster.broadcast({ type: 'signal', data: { symbol, aggregate, strategies: strategyResults, regime: regimeInfo, multiTf, optionsFlow, price: currentPrice, timestamp: new Date().toISOString() } });
    }

    // Skip AI only when the aggregate signal is genuinely noise-level — saves quota
    // while still letting the AI weigh in on borderline (0.12–0.18) setups.
    const hasOpenPosition = (await this.paperClient.getPortfolioValue(this.currentPrices))
      .positions.some(p => p.symbol === symbol);
    const SIGNAL_THRESHOLD = 0.12;
    if (Math.abs(aggregate.score) < SIGNAL_THRESHOLD && !hasOpenPosition) {
      console.log(`[HermesTrader] ${symbol}: signal too weak (${aggregate.score}) — skipping AI`);
      return;
    }

    // Whipsaw guard: don't re-enter a symbol that just stopped out. A would-be BUY with
    // no existing position is the only case to skip pre-AI (we still want AI for exits).
    if (aggregate.action === 'BUY' && !hasOpenPosition && await this.inStopLossCooldown(symbol)) {
      console.log(`[HermesTrader] ${symbol}: in post-stop-loss cooldown — skipping BUY consideration`);
      return;
    }

    const portfolio = await this.paperClient.getPortfolioValue(this.currentPrices);
    const memoryContext = await this.hermes.getContext({ topic: `trading:${symbol}`, interactionType: 'trade_analysis' });
    const systemPrompt = this.hermes.buildSystemPrompt(memoryContext.prompt);

    const prompt = buildTradingPrompt({
      symbol, quote, candles, strategyResults, aggregate, portfolio,
      riskParams: { ...this.riskParams, minConfidence: this.minConfidence },
      news, regimeInfo, multiTf, optionsFlow
    });

    let aiResponse, decision;
    try {
      aiResponse = await callChatCompletion({ apiKey: this.apiKey, prompt, systemPrompt, model: this.model });
      decision = parseDecision(aiResponse, symbol);
    } catch (err) {
      console.error(`[HermesTrader] AI decision failed for ${symbol}:`, err.message);
      return;
    }

    // Blend strategy aggregate with AI decision so both have a vote in the action direction.
    // Blending determines WHAT to do; raw AI confidence determines HOW SURE the AI is.
    // Separating these prevents the gate from blocking confident AI calls just because the
    // strategies happen to point the opposite way (which is common — daily candles lag).
    let rawAiConf = decision.confidence; // preserved for the confidence gate
    const rawAiAction = decision.action;  // AI's directional intent before blending (used for agreement analysis)
    {
      const BLEND_THRESHOLD = 0.05; // minimum blended score to take a directional stance

      const rawAction = rawAiAction;
      const rawConf   = decision.confidence;
      rawAiConf = rawConf; // capture before overwriting decision

      // Strategy score: aggregate.score is already directional (negative = SELL bias)
      const stratScore = Math.max(-1, Math.min(1, aggregate.score));

      // AI score: direction × confidence
      const aiScore = rawAction === 'BUY'  ?  rawConf
                    : rawAction === 'SELL' ? -rawConf
                    : 0;

      // --- Direction: weight the STRONGER conviction more heavily ---
      // A fixed 45/55 split let a near-zero (diluted) strategy score drag a confident AI
      // call toward HOLD. Instead, give more weight to whichever side has the stronger
      // signal so genuine conviction — from either source — isn't washed out.
      const aiMag    = Math.abs(aiScore);
      const stratMag = Math.abs(stratScore);
      const wAi      = 0.5 + 0.5 * (aiMag / (aiMag + stratMag || 1)); // 0.5 .. 1.0
      const wStrat   = 1 - wAi;
      const blended  = (stratScore * wStrat) + (aiScore * wAi);
      const blendedAction = blended > BLEND_THRESHOLD ? 'BUY'
                          : blended < -BLEND_THRESHOLD ? 'SELL'
                          : 'HOLD';

      // --- Confidence: honest conviction, NOT the diluted blend magnitude ---
      // The old code recorded |blended|, which collapsed to ~0.55×AI whenever the
      // strategies were mushy (the common case for anti-correlated strategies) — making
      // every decision LOOK timid. Instead, start from the AI's own confidence and let
      // CORROBORATING strategy evidence RAISE it; only haircut on genuine conflict.
      const aiDir    = aiScore    > 0 ? 1 : aiScore    < 0 ? -1 : 0;
      const stratDir = stratScore > 0.05 ? 1 : stratScore < -0.05 ? -1 : 0;
      let conviction;
      if (aiDir !== 0 && aiDir === stratDir) {
        conviction = Math.min(0.95, rawConf + 0.12 * stratMag + 0.08 * (aggregate.consensus ?? 0));
      } else if (aiDir !== 0 && stratDir !== 0 && aiDir !== stratDir) {
        conviction = rawConf * 0.85; // genuine cross-signal conflict — modest haircut
      } else {
        conviction = rawConf; // one side neutral — take the AI at face value
      }

      console.log(`[HermesTrader] ${symbol}: AI=${rawAction}(${(rawConf * 100).toFixed(0)}%) strat=${aggregate.action}(${stratScore.toFixed(2)}) → blended=${blendedAction}(score:${blended.toFixed(2)}, conv:${(conviction * 100).toFixed(0)}%)`);

      decision.action     = blendedAction;
      decision.confidence = parseFloat(conviction.toFixed(3));

      // When the AI said HOLD but the strategy signal pushed a direction, the conviction
      // is strategy-only. Gate on that signal's strength (capped) — the AI's HOLD does not
      // corroborate it, so it must stand on the strategy evidence alone.
      if (rawAiAction === 'HOLD' && blendedAction !== 'HOLD') {
        rawAiConf = Math.min(0.6, stratMag);
        decision.confidence = parseFloat(rawAiConf.toFixed(3));
      }
    }

    // Resolve effective minimum — guard against 0 and NaN
    const minConf = (typeof this.minConfidence === 'number' && !isNaN(this.minConfidence) && this.minConfidence > 0)
      ? this.minConfidence : 0.5;

    const isExit = decision.action === 'SELL' && hasOpenPosition;
    const baseMinConf = isExit
      ? Math.min(minConf, (this.minExitConfidence > 0 ? this.minExitConfidence : 0.30))
      : minConf;

    // --- Agreement-aware confidence gate ---
    // When AI and strategies point the same direction, the combined evidence is stronger
    // than either signal alone. Scale down the minimum confidence threshold proportionally
    // to how many strategies agree (aggregate.consensus = fraction of strategies in agreement).
    // Derive the strategy's lean from the SIGN of the aggregate score, not its thresholded
    // action. Anti-correlated strategies rarely clear the action threshold together, so the
    // action is usually HOLD even when there's a real directional tilt — keying off the score
    // lets a confident AI call still earn the agreement discount when the tilt corroborates it.
    const aiDir    = rawAiAction === 'BUY' ? 1 : rawAiAction === 'SELL' ? -1 : 0;
    const stratDir = aggregate.score > 0.05 ? 1 : aggregate.score < -0.05 ? -1 : 0;
    const signalsAgree = aiDir !== 0 && aiDir === stratDir;
    const consensus = aggregate.consensus ?? 0;

    let effectiveMinConf = baseMinConf;
    if (signalsAgree && consensus > 0) {
      // Reduce threshold in proportion to consensus strength (max 40% reduction of base)
      const discount = baseMinConf * 0.40 * consensus;
      effectiveMinConf = Math.max(0.20, baseMinConf - discount);

      // Unanimous agreement (every strategy + AI aligned): apply an extra floor reduction
      if (consensus >= 1.0) {
        effectiveMinConf = Math.max(0.15, effectiveMinConf - 0.05);
      }
    }

    // Anti-paralysis: holding a losing position while both signals say SELL is strictly worse
    // than acting. Use the lowest reasonable floor so we exit cleanly.
    if (isExit && signalsAgree) {
      const openPos = portfolio.positions.find(p => p.symbol === symbol);
      if (openPos && currentPrice < openPos.avg_price) {
        effectiveMinConf = Math.max(0.15, effectiveMinConf - 0.05);
      }
    }

    const agreementTag = signalsAgree
      ? ` [AI+strat agree, consensus=${(consensus * 100).toFixed(0)}% → min↓ ${(effectiveMinConf * 100).toFixed(0)}%]`
      : ` [AI+strat diverge → min=${(effectiveMinConf * 100).toFixed(0)}%]`;

    console.log(`[HermesTrader] ${symbol}: ${decision.action} | rawAI=${rawAiAction}(${(rawAiConf * 100).toFixed(0)}%) gate=${(effectiveMinConf * 100).toFixed(0)}%${isExit ? '[exit]' : ''}${agreementTag}`);

    // --- Confidence gate ---
    // Gate uses rawAiConf — the AI's own stated confidence — not blendedConf.
    // Blended confidence is a magnitude that shrinks whenever AI and strategies diverge,
    // which is common since daily-candle strategies lag intraday price moves. Gating on
    // blended magnitude would block even highly confident AI calls. Instead we ask:
    // "is the AI itself confident enough?" The blended action already incorporates the
    // strategy view; this gate decides whether to act on it.
    if (rawAiConf < effectiveMinConf) {
      const originalAction = decision.action;
      console.log(`[HermesTrader] ${symbol}: ${originalAction} @ ${(rawAiConf * 100).toFixed(0)}% AI confidence < ${(effectiveMinConf * 100).toFixed(0)}% minimum — reconsidering`);
      if (this.broadcaster) {
        this.broadcaster.broadcast({ type: 'status', data: { symbol, note: 'reconsidering_low_confidence' } });
      }

      const agreementCtx = signalsAgree
        ? `\nIMPORTANT CONTEXT: The quantitative strategy signals AGREE with your ${originalAction} direction (consensus: ${(consensus * 100).toFixed(0)}% of strategies). If the evidence is genuinely there, your confidence should reflect that corroboration — do not artificially deflate it. However, if you are genuinely uncertain despite the strategy agreement, HOLD is acceptable.`
        : `\nNOTE: The quantitative strategy signals diverge from your ${originalAction} direction — they lean ${aggregate.action}. This disagreement is why the confidence bar is higher. If you cannot reconcile the divergence with high conviction, HOLD is the right call.`;

      const holdHint = originalAction === 'HOLD'
        ? `You chose HOLD but with only ${(rawAiConf * 100).toFixed(0)}% confidence — you may be missing a clear signal. Re-examine whether the data actually supports a BUY or SELL with high conviction. If no strong signal exists, HOLD is fine.`
        : `Your previous decision was ${originalAction} with confidence ${(rawAiConf * 100).toFixed(0)}%, which is too low to act on. Re-examine whether the setup genuinely supports this trade, or if HOLD is the more honest call.`;

      const reconsiderPrompt = `${prompt}

=== RECONSIDER ===
${holdHint}${agreementCtx}
Minimum confidence to execute a BUY or SELL: ${(effectiveMinConf * 100).toFixed(0)}%.
Be critical and honest. Do not inflate confidence to clear the bar.
Respond with ONLY the same JSON format as before.`;

      try {
        const reconsidered = await callChatCompletion({ apiKey: this.apiKey, prompt: reconsiderPrompt, systemPrompt, model: this.model });
        const d2 = parseDecision(reconsidered, symbol);
        if (d2.action !== 'HOLD' && d2.confidence >= effectiveMinConf) {
          console.log(`[HermesTrader] ${symbol}: reconsidered → ${d2.action} @ ${(d2.confidence * 100).toFixed(0)}%`);
          decision = d2;
          rawAiConf = d2.confidence;
          aiResponse = reconsidered;
        } else if (originalAction !== 'HOLD') {
          // Was a BUY/SELL and still couldn't clear the bar — block it
          console.log(`[HermesTrader] ${symbol}: still below threshold after reconsideration (${d2.action} @ ${(d2.confidence * 100).toFixed(0)}%) — blocking`);
          await db.recordRiskEvent({
            eventType: 'low_confidence_hold',
            symbol,
            severity: 'info',
            message: `Skipped ${originalAction} on ${symbol}: confidence below ${(effectiveMinConf * 100).toFixed(0)}% after reconsideration`
          });
          await this.hermes.rememberInteraction({
            userId: 'hermes-trader',
            topic: `trading:${symbol}`,
            interactionType: 'trade_analysis',
            content: prompt,
            summary: `HOLD ${symbol} @ $${currentPrice.toFixed(2)} — low confidence after reconsideration`,
            note: `${symbol}: forced HOLD — confidence stayed below ${(effectiveMinConf * 100).toFixed(0)}%`,
            confidence: Math.round(d2.confidence * 5)
          });
          return;
        } else {
          // Was HOLD and no confident signal found — HOLD is the safe default, accept it
          console.log(`[HermesTrader] ${symbol}: reconsidered → still HOLD @ ${(d2.confidence * 100).toFixed(0)}% — accepted`);
          decision = d2;
        }
      } catch (err) {
        if (originalAction !== 'HOLD') {
          // Don't act on a low-confidence BUY/SELL if reconsideration fails
          console.error(`[HermesTrader] Reconsideration failed for ${symbol}, blocking:`, err.message);
          return;
        }
        // Low-confidence HOLD + failed reconsideration → stick with HOLD (safe)
        console.error(`[HermesTrader] Reconsideration failed for ${symbol}, accepting original HOLD:`, err.message);
      }
    }

    // Publish the AI's final evaluation to the signal feed — this is what the dashboard shows
    // as the "AI evaluation." Without this, only pre-AI strategy signals appear in the feed.
    await db.recordSignal({
      symbol, strategy: 'ai', action: decision.action,
      strength: decision.confidence, price: currentPrice,
      indicators: { keySignals: decision.keySignals, risks: decision.risks },
      actedOn: decision.action !== 'HOLD',
      source: 'ai', regime: regimeInfo.regime
    });
    if (this.broadcaster) {
      this.broadcaster.broadcast({
        type: 'signal',
        data: {
          symbol,
          aggregate: { action: decision.action, score: decision.confidence * (decision.action === 'SELL' ? -1 : 1) },
          strategies: [{ strategy: 'ai', action: decision.action, score: decision.confidence, signals: decision.keySignals.slice(0, 3) }],
          price: currentPrice,
          timestamp: new Date().toISOString(),
          source: 'ai'
        }
      });
    }

    // Post-AI whipsaw guard: never re-enter a symbol that just stopped out, even if the AI
    // (with an existing-position context) still lands on BUY.
    if (decision.action === 'BUY' && await this.inStopLossCooldown(symbol)) {
      console.log(`[HermesTrader] ${symbol}: BUY blocked — within post-stop-loss cooldown`);
      await db.recordRiskEvent({
        eventType: 'cooldown_block',
        symbol,
        severity: 'info',
        message: `BUY ${symbol} blocked: within post-stop-loss cooldown window`
      });
      return;
    }

    const positions = await db.getAllPositions();
    const validation = await this.riskManager.validate(decision, {
      cashBalance: portfolio.cashBalance,
      portfolioValue: portfolio.totalValue,
      positions,
      currentPrice
    });

    if (!validation.approved) {
      console.log(`[HermesTrader] Trade rejected for ${symbol}:`, validation.rejections.join('; '));
      if (this.broadcaster) {
        this.broadcaster.broadcast({ type: 'trade_rejected', data: { symbol, decision, rejections: validation.rejections } });
      }
      return;
    }

    if (validation.warnings.length) {
      console.log(`[HermesTrader] Risk warnings for ${symbol}:`, validation.warnings.join('; '));
    }

    // Hard block — belt-and-suspenders in case any path above missed the gate.
    if (decision.action !== 'HOLD' && rawAiConf < effectiveMinConf) {
      console.warn(`[HermesTrader] ${symbol}: AI confidence ${(rawAiConf * 100).toFixed(0)}% still below ${(effectiveMinConf * 100).toFixed(0)}% at execution — BLOCKED`);
      return;
    }

    if (decision.action === 'HOLD' || validation.adjustedQuantity === 0) {
      await this.hermes.rememberInteraction({
        userId: 'hermes-trader',
        topic: `trading:${symbol}`,
        interactionType: 'trade_analysis',
        content: prompt,
        summary: `HOLD ${symbol} @ $${currentPrice.toFixed(2)} — ${decision.reasoning.slice(0, 200)}`,
        note: `${symbol}: HOLD (confidence: ${(decision.confidence * 100).toFixed(0)}%) — ${decision.keySignals.slice(0, 2).join(', ')}`,
        confidence: Math.round(decision.confidence * 5)
      });
      return;
    }

    decision.quantity = validation.adjustedQuantity;

    let result;
    try {
      if (decision.action === 'BUY') {
        result = await this.paperClient.executeBuy({
          symbol, quantity: decision.quantity, price: currentPrice,
          strategy: decision.strategy, confidence: decision.confidence,
          reasoning: decision.reasoning, keySignals: decision.keySignals,
          risks: decision.risks, stopLoss: decision.stopLoss, aiRawResponse: aiResponse,
          stopLossPct: this.riskParams.stopLossPct, takeProfitPct: this.riskParams.takeProfitPct
        });
      } else if (decision.action === 'SELL') {
        result = await this.paperClient.executeSell({
          symbol, quantity: decision.quantity, price: currentPrice,
          strategy: decision.strategy, confidence: decision.confidence,
          reasoning: decision.reasoning, keySignals: decision.keySignals,
          risks: decision.risks, aiRawResponse: aiResponse
        });
      }
    } catch (err) {
      console.error(`[HermesTrader] Execution failed for ${symbol}:`, err.message);
      return;
    }

    console.log(`[HermesTrader] Executed: ${decision.action} ${decision.quantity} ${symbol} @ $${currentPrice.toFixed(2)}`);

    if (decision.action === 'SELL' && result) {
      try {
        const buyTrade = await db.getLastBuyTrade(symbol);
        const entryTime = buyTrade
          ? buyTrade.created_at
          : new Date(Date.now() - 86400000).toISOString();
        await attributeCompletedTrade({
          symbol, action: 'SELL', pnl: result.pnl,
          regime: regimeInfo.regime, entryTime, exitTime: new Date().toISOString(),
          strategies: this.enabledStrategies, defaultWeights: regimeInfo.defaultWeights
        });
      } catch (err) {
        console.warn(`[HermesTrader] Weight attribution failed for ${symbol}:`, err.message);
      }
    }

    await this.hermes.rememberInteraction({
      userId: 'hermes-trader',
      topic: `trading:${symbol}`,
      interactionType: 'trade_execution',
      content: `${decision.action} ${decision.quantity} ${symbol} @ $${currentPrice.toFixed(2)}`,
      summary: `${decision.action} ${decision.quantity} ${symbol} @ $${currentPrice.toFixed(2)} — ${decision.reasoning.slice(0, 300)}`,
      note: `Executed ${decision.action} ${symbol}: strategy=${decision.strategy}, confidence=${(decision.confidence * 100).toFixed(0)}%, signals=${decision.keySignals.slice(0, 2).join(', ')}`,
      metadata: { tradeId: result.tradeId, action: decision.action, quantity: decision.quantity, price: currentPrice, strategy: decision.strategy },
      confidence: Math.round(decision.confidence * 5)
    });

    if (this.broadcaster) {
      this.broadcaster.broadcast({ type: 'trade', data: { ...result, decision, timestamp: new Date().toISOString() } });
    }
  }

  async manageExits() {
    const positions = await db.getAllPositions();
    if (!positions.length) return;

    // Update trailing highs before evaluating exits
    for (const pos of positions) {
      const price = this.currentPrices[pos.symbol];
      if (price && price > (pos.highest_price || 0)) {
        await db.updatePositionHigh(pos.symbol, price);
      }
    }

    const exits = this.riskManager.checkExits(positions, this.currentPrices);
    for (const ex of exits) {
      console.log(`[HermesTrader] ${ex.reason} triggered: ${ex.symbol} P&L=${ex.pnlPct >= 0 ? '+' : ''}${(ex.pnlPct * 100).toFixed(2)}%`);
      try {
        const result = await this.paperClient.executeExit({
          symbol: ex.symbol, quantity: ex.quantity, price: ex.currentPrice, reason: ex.reason
        });
        if (result && this.broadcaster) {
          this.broadcaster.broadcast({ type: 'stop_loss', data: { ...result, pnlPct: ex.pnlPct } });
        }
        if (result) {
          try {
            const ri = this.lastRegimeBySymbol[ex.symbol];
            if (ri) {
              const buyTrade = await db.getLastBuyTrade(ex.symbol);
              const entryTime = buyTrade
                ? buyTrade.created_at
                : new Date(Date.now() - 86400000).toISOString();
              await attributeCompletedTrade({
                symbol: ex.symbol, action: 'SELL', pnl: result.pnl,
                regime: ri.regime, entryTime, exitTime: new Date().toISOString(),
                strategies: this.enabledStrategies, defaultWeights: ri.defaultWeights
              });
            }
          } catch (err) {
            console.warn(`[HermesTrader] Weight attribution failed for exit ${ex.symbol}:`, err.message);
          }
        }
      } catch (err) {
        console.error(`[HermesTrader] Exit execution failed for ${ex.symbol}:`, err.message);
      }
    }
  }

  // True if the symbol had a protective exit within the cooldown window
  async inStopLossCooldown(symbol) {
    if (!this.stopLossCooldownMs) return false;
    const last = await db.getRecentProtectiveExit(symbol);
    if (!last) return false;
    const exitTime = new Date(last.created_at.replace(' ', 'T') + 'Z').getTime();
    return (Date.now() - exitTime) < this.stopLossCooldownMs;
  }

  getDateDaysAgo(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d;
  }

  pause() { this.status = 'paused'; console.log('[HermesTrader] Paused'); }
  resume() { this.status = 'running'; console.log('[HermesTrader] Resumed'); }
  getStatus() {
    return {
      status: this.status,
      lastCycleAt: this.lastCycleAt,
      nextCycleAt: this.nextCycleAt,
      cycleCount: this.cycleCount,
      symbolsWatched: this.symbols,
      enabledStrategies: this.enabledStrategies,
      minConfidence: this.minConfidence,
      marketOpen: isMarketOpen(),
      currentPrices: this.currentPrices
    };
  }
}

module.exports = TraderAgent;
