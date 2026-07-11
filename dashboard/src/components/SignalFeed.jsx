import { useEffect, useState, Fragment } from 'react'
import { api } from '../lib/api'
import { useSocket } from '../lib/useSocket'
import { Radio, TrendingUp, TrendingDown, Minus, ChevronDown, ChevronRight, Brain, AlertTriangle, Zap } from 'lucide-react'

// SQLite CURRENT_TIMESTAMP gives '2024-06-24 14:30:00' (no T, no Z).
// new Date() is non-standard on that format — convert to explicit ISO UTC.
function parseTime(s) {
  if (!s) return 0
  const iso = s.includes('T') ? s : s.replace(' ', 'T') + 'Z'
  return new Date(iso).getTime()
}

function formatTimestamp(ms) {
  return new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

// ─── Normalization helpers ─────────────────────────────────────────────────

function normalizeSignal(s) {
  return {
    _type: 'signal',
    _id: `sig-${s.id}`,
    _time: s.created_at,
    symbol: s.symbol,
    action: s.action,
    source: s.source || 'agent',
    strategy: s.strategy,
    strength: s.strength,
    price: s.price,
    indicators: s.indicators,
    aggregate: { action: s.action, score: (s.strength || 0) * (s.action === 'SELL' ? -1 : 1) },
    strategies: []
  }
}

function normalizeTrade(t) {
  return {
    _type: 'trade',
    _id: `trade-${t.id}`,
    _time: t.created_at,
    ...t,
    key_signals: t.key_signals_json ? JSON.parse(t.key_signals_json) : [],
    risks: t.risks_json ? JSON.parse(t.risks_json) : []
  }
}

function normalizeLiveTrade(data, uid) {
  const dec = data.decision || {}
  return {
    _type: 'trade',
    _id: `trade-live-${uid}`,
    _time: data.timestamp || new Date().toISOString(),
    symbol: data.symbol,
    action: data.action,
    quantity: data.quantity,
    price: data.price,
    pnl: data.pnl ?? 0,
    confidence: dec.confidence ?? data.confidence,
    reasoning: dec.reasoning || data.reasoning,
    key_signals: dec.keySignals || data.key_signals || [],
    risks: dec.risks || data.risks || [],
    stop_loss: dec.stopLoss ?? data.stop_loss,
    strategy: dec.strategy || data.strategy || data.reason,
    source: data.reason || 'agent'
  }
}

// ─── Thought process panel (inside expanded trade rows) ────────────────────

function ThoughtProcess({ item }) {
  return (
    <div style={{ padding: '14px 16px', background: 'var(--bg-primary)', borderTop: '1px solid var(--border)', fontSize: 12 }}>
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ flex: 2, minWidth: 260 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, color: 'var(--accent)' }}>
            <Brain size={12} />
            <span style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Chain of Thought</span>
          </div>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0, fontSize: 12 }}>
            {item.reasoning || 'No reasoning recorded.'}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 200 }}>
          {item.key_signals?.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, color: 'var(--bullish)' }}>
                <Zap size={12} />
                <span style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Key Signals</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 14, color: 'var(--text-secondary)', lineHeight: 1.8, fontSize: 11 }}>
                {item.key_signals.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
          {item.risks?.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, color: 'var(--warning)' }}>
                <AlertTriangle size={12} />
                <span style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Risks</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 14, color: 'var(--text-secondary)', lineHeight: 1.8, fontSize: 11 }}>
                {item.risks.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 11, color: 'var(--text-muted)' }}>
        {item.strategy && <span>Strategy: <span style={{ color: 'var(--accent)' }}>{item.strategy}</span></span>}
        {item.confidence != null && (
          <span>Confidence: <span style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{(item.confidence * 100).toFixed(0)}%</span></span>
        )}
        {item.stop_loss && (
          <span>Stop Loss: <span style={{ color: 'var(--bearish)', fontVariantNumeric: 'tabular-nums' }}>${Number(item.stop_loss).toFixed(2)}</span></span>
        )}
      </div>
    </div>
  )
}

// ─── Trade row (BUY / SELL execution) ─────────────────────────────────────

function TradeRow({ item, isNew, isExpanded, onToggle }) {
  const pnl = Number(item.pnl || 0)
  const actionColor = item.action === 'BUY' ? 'var(--bullish)' : 'var(--bearish)'
  const ActionIcon = item.action === 'BUY' ? TrendingUp : TrendingDown
  const canExpand = !!(item.reasoning || item.key_signals?.length)

  return (
    <Fragment>
      <div
        className="card"
        onClick={canExpand ? onToggle : undefined}
        style={{
          padding: '12px 14px',
          marginBottom: 4,
          animation: isNew ? 'fadeIn 0.25s ease' : 'none',
          borderLeft: `3px solid ${actionColor}`,
          borderRadius: '0 4px 4px 0',
          cursor: canExpand ? 'pointer' : 'default',
          background: isExpanded ? 'rgba(255,255,255,0.025)' : undefined
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ color: 'var(--text-muted)', width: 14, flexShrink: 0, display: 'flex', alignItems: 'center' }}>
            {canExpand
              ? (isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />)
              : <span style={{ width: 13 }} />}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flex: 1 }}>
            <ActionIcon size={13} color={actionColor} />
            <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 13, fontFamily: 'ui-monospace, monospace' }}>{item.symbol}</span>
            <span className={`badge badge-${item.action.toLowerCase()}`}>{item.action}</span>
            {item.quantity != null && (
              <>
                <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{item.quantity}×</span>
                <span style={{ color: 'var(--text-secondary)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>@ ${Number(item.price).toFixed(2)}</span>
              </>
            )}
          </div>

          {item.action === 'SELL' && (
            <span style={{ fontSize: 12, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: pnl >= 0 ? 'var(--bullish)' : 'var(--bearish)' }}>
              {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
            </span>
          )}

          {item.confidence != null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 44, height: 3, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
                <div style={{ width: `${(item.confidence || 0) * 100}%`, height: '100%', background: 'var(--accent)', borderRadius: 2 }} />
              </div>
              <span style={{ fontSize: 11, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>{((item.confidence || 0) * 100).toFixed(0)}%</span>
            </div>
          )}

          <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'ui-monospace, monospace' }}>
            {formatTimestamp(parseTime(item._time))}
          </span>
        </div>
      </div>

      {isExpanded && (
        <div className="card" style={{ marginBottom: 4, borderRadius: '0 4px 4px 0', borderLeft: `3px solid ${actionColor}`, overflow: 'hidden', padding: 0 }}>
          <ThoughtProcess item={item} />
        </div>
      )}
    </Fragment>
  )
}

// ─── Signal row (strategy aggregate or AI evaluation) ─────────────────────

function SignalRow({ item, isNew }) {
  const action = item.aggregate?.action || item.action || 'HOLD'
  const score = item.aggregate?.score ?? item.strength ?? 0
  const strategies = item.strategies || []
  const isAi = item.source === 'ai'
  const ActionIcon = action === 'BUY' ? TrendingUp : action === 'SELL' ? TrendingDown : Minus
  const actionColor = action === 'BUY' ? 'var(--bullish)' : action === 'SELL' ? 'var(--bearish)' : 'var(--text-muted)'

  return (
    <div
      className="card card-hover"
      style={{
        padding: '11px 14px 11px 28px',
        marginBottom: 4,
        animation: isNew ? 'fadeIn 0.25s ease' : 'none',
        borderLeft: `2px solid ${actionColor}`,
        borderRadius: '0 4px 4px 0'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
          <ActionIcon size={13} color={actionColor} />
          <span style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 13, fontFamily: 'ui-monospace, monospace' }}>{item.symbol}</span>
          <span className={`badge badge-${action.toLowerCase()}`}>{action}</span>
          {isAi && (
            <span style={{ fontSize: 9, color: 'var(--accent)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', border: '1px solid var(--accent)', borderRadius: 3, padding: '1px 5px' }}>
              AI
            </span>
          )}
          {item.price && (
            <span style={{ color: 'var(--text-muted)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>@ ${Number(item.price).toFixed(2)}</span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 50, height: 3, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ width: `${Math.abs(score) * 100}%`, height: '100%', background: actionColor, borderRadius: 2 }} />
          </div>
          <span style={{ fontSize: 11, color: actionColor, fontVariantNumeric: 'tabular-nums' }}>{(Math.abs(score) * 100).toFixed(0)}%</span>
        </div>

        <span style={{ fontSize: 9, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.6 }}>SIG</span>
        <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'ui-monospace, monospace' }}>
          {formatTimestamp(parseTime(item._time || item.timestamp || item.created_at))}
        </span>
      </div>

      {strategies.length > 0 && (
        <div style={{ marginTop: 8, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {strategies.map(s => {
            const c = s.action === 'BUY' ? 'var(--bullish)' : s.action === 'SELL' ? 'var(--bearish)' : 'var(--text-muted)'
            return (
              <div key={s.strategy} style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                <span style={{ textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.06em' }}>{s.strategy}:</span>{' '}
                <span style={{ color: c }}>{s.action}</span>
                <span> ({s.score >= 0 ? '+' : ''}{s.score.toFixed(2)})</span>
                {s.signals?.[0] && <span> — {s.signals[0]}</span>}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Dispatcher ────────────────────────────────────────────────────────────

function FeedRow({ item, isNew, expanded, onToggle }) {
  const isExpanded = expanded.has(item._id)
  const toggle = () => onToggle(item._id)
  if (item._type === 'trade') {
    return <TradeRow item={item} isNew={isNew} isExpanded={isExpanded} onToggle={toggle} />
  }
  return <SignalRow item={item} isNew={isNew} />
}

// ─── Main component ────────────────────────────────────────────────────────

export default function SignalFeed() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [newId, setNewId] = useState(null)
  const [expanded, setExpanded] = useState(new Set())
  const [filter, setFilter] = useState('all') // 'all' | 'trades' | 'signals'
  const [agentStatus, setAgentStatus] = useState(null)

  useEffect(() => {
    const fetchFromDb = () =>
      Promise.all([
        api.getSignals({ limit: 100 }),
        api.getTrades({ limit: 100 }),
        api.getAgentStatus().catch(() => null)
      ]).then(([sigRes, tradeRes, status]) => {
        const signals = (sigRes.signals || []).map(normalizeSignal)
        const trades = (tradeRes.trades || []).map(normalizeTrade)
        setItems([...signals, ...trades].sort((a, b) => parseTime(b._time) - parseTime(a._time)))
        if (status) setAgentStatus(status)
      }).catch(console.error)

    fetchFromDb().finally(() => setLoading(false))
    const t = setInterval(fetchFromDb, 10000)
    return () => clearInterval(t)
  }, [])

  useSocket((msg) => {
    if (msg.type === 'status') {
      setAgentStatus(prev => ({ ...prev, ...msg.data }))
      return
    }
    if (msg.type === 'signal' || msg.type === 'webhook_signal') {
      const data = msg.data
      const uid = Date.now()
      const item = {
        _type: 'signal',
        _id: `sig-live-${uid}`,
        _time: data.timestamp || new Date().toISOString(),
        symbol: data.symbol,
        action: data.aggregate?.action || 'HOLD',
        source: data.source || 'agent',
        price: data.price,
        aggregate: data.aggregate,
        strategies: data.strategies || []
      }
      setNewId(item._id)
      setItems(prev => [item, ...prev.slice(0, 149)])
      setTimeout(() => setNewId(null), 400)
    } else if (msg.type === 'trade' || msg.type === 'stop_loss') {
      const uid = Date.now()
      const item = normalizeLiveTrade(msg.data, uid)
      setNewId(item._id)
      setItems(prev => [item, ...prev.slice(0, 149)])
      setTimeout(() => setNewId(null), 400)
    }
  })

  const toggle = (id) => setExpanded(prev => {
    const next = new Set(prev)
    next.has(id) ? next.delete(id) : next.add(id)
    return next
  })

  const tradeItems = items.filter(i => i._type === 'trade')
  const signalItems = items.filter(i => i._type === 'signal')
  const visibleItems = filter === 'trades' ? tradeItems : filter === 'signals' ? signalItems : items

  const isMarketClosed = agentStatus && !agentStatus.marketOpen
  const isAgentIdle = agentStatus && (agentStatus.status === 'idle' || agentStatus.status === 'paused' || agentStatus.status === 'stopped')
  const lastCycle = agentStatus?.lastCycleAt
  const minutesAgo = lastCycle ? Math.round((Date.now() - parseTime(lastCycle)) / 60000) : null

  return (
    <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <style>{`@keyframes fadeIn { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: translateY(0); } }`}</style>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div>
          <div className="section-label">Live Feed</div>
          <h1 style={{ fontSize: 18, fontWeight: 700, margin: '4px 0 0', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>Signal Feed</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 12 }}>
          <div className="live-dot" style={{ background: isAgentIdle || isMarketClosed ? 'var(--text-muted)' : 'var(--bullish)' }} />
          <span style={{ fontSize: 11, color: isAgentIdle || isMarketClosed ? 'var(--text-muted)' : 'var(--bullish)', fontWeight: 600 }}>
            {isMarketClosed ? 'Market Closed' : isAgentIdle ? 'Idle' : 'Live'}
          </span>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
          {[['all', 'All', items.length], ['trades', 'Trades', tradeItems.length], ['signals', 'Signals', signalItems.length]].map(([val, label, count]) => (
            <button
              key={val}
              onClick={() => setFilter(val)}
              style={{
                fontSize: 11, fontWeight: 600, padding: '4px 10px', borderRadius: 4,
                border: `1px solid ${filter === val ? 'var(--accent)' : 'var(--border)'}`,
                cursor: 'pointer',
                background: filter === val ? 'rgba(0,229,160,0.15)' : 'var(--bg-surface)',
                color: filter === val ? 'var(--accent)' : 'var(--text-secondary)',
                display: 'flex', alignItems: 'center', gap: 5
              }}
            >
              {label}
              <span style={{ fontSize: 10, opacity: 0.7 }}>{count}</span>
            </button>
          ))}
        </div>
      </div>

      {(isMarketClosed || isAgentIdle) && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 4, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>⏸</span>
          <span>
            {isMarketClosed ? 'Market is closed — agent is not generating new signals.' : `Agent is ${agentStatus?.status}.`}
            {minutesAgo != null && ` Last cycle ${minutesAgo}m ago.`}
          </span>
        </div>
      )}

      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        {filter === 'trades'
          ? `${tradeItems.length} executed trade${tradeItems.length !== 1 ? 's' : ''}. Each is an actual BUY or SELL — click to expand the AI's reasoning.`
          : filter === 'signals'
            ? `${signalItems.length} strategy/AI signal${signalItems.length !== 1 ? 's' : ''}. These are evaluations, not executions.`
            : 'Every evaluation — strategy signals, AI decisions, and executed trades. Click a BUY or SELL trade to expand the AI\'s chain of thought.'
        }
      </div>

      {loading ? (
        <div style={{ color: 'var(--text-muted)' }}>Loading...</div>
      ) : visibleItems.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
          <Radio size={22} style={{ marginBottom: 10, opacity: 0.3 }} />
          <div style={{ fontSize: 12 }}>
            {items.length === 0 ? 'No activity yet. Start the agent to see live signals.' : `No ${filter} found.`}
          </div>
        </div>
      ) : (
        <div className="scrollbar-thin" style={{ maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' }}>
          {visibleItems.map(item => (
            <FeedRow
              key={item._id}
              item={item}
              isNew={item._id === newId}
              expanded={expanded}
              onToggle={toggle}
            />
          ))}
        </div>
      )}
    </div>
  )
}
