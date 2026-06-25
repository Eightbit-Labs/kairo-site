import { useEffect, useState, Fragment } from 'react'
import { api } from '../lib/api'
import { ChevronDown, ChevronRight, Brain, AlertTriangle, Zap } from 'lucide-react'

function ThoughtProcess({ trade }) {
  return (
    <div style={{ padding: '14px 16px', background: 'var(--bg-primary)', borderTop: '1px solid var(--border)', fontSize: 12 }}>
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ flex: 2, minWidth: 260 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, color: 'var(--accent)' }}>
            <Brain size={12} />
            <span style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Chain of Thought</span>
          </div>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0, fontSize: 12 }}>
            {trade.reasoning || 'No reasoning recorded.'}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 200 }}>
          {trade.key_signals?.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, color: 'var(--bullish)' }}>
                <Zap size={12} />
                <span style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Key Signals</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 14, color: 'var(--text-secondary)', lineHeight: 1.8, fontSize: 11 }}>
                {trade.key_signals.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
          {trade.risks?.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, color: 'var(--warning)' }}>
                <AlertTriangle size={12} />
                <span style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Risks</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 14, color: 'var(--text-secondary)', lineHeight: 1.8, fontSize: 11 }}>
                {trade.risks.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 11, color: 'var(--text-muted)' }}>
        <span>Strategy: <span style={{ color: 'var(--accent)' }}>{trade.strategy}</span></span>
        <span>Confidence: <span style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{(trade.confidence * 100).toFixed(0)}%</span></span>
        {trade.stop_loss && <span>Stop Loss: <span style={{ color: 'var(--bearish)', fontVariantNumeric: 'tabular-nums' }}>${Number(trade.stop_loss).toFixed(2)}</span></span>}
        <span>Source: <span style={{ color: 'var(--text-secondary)' }}>{trade.source}</span></span>
      </div>
    </div>
  )
}

export default function TradeLog({ liveTrades }) {
  const [trades, setTrades] = useState([])
  const [expanded, setExpanded] = useState(new Set())
  const [filter, setFilter] = useState({ symbol: '', strategy: '', action: '' })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.getTrades({ limit: 100 }).then(r => setTrades(r.trades)).catch(console.error).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (liveTrades) setTrades(prev => [liveTrades, ...prev.slice(0, 199)])
  }, [liveTrades])

  const toggle = (id) => {
    setExpanded(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const filtered = trades.filter(t =>
    (!filter.symbol || t.symbol.includes(filter.symbol.toUpperCase())) &&
    (!filter.strategy || t.strategy === filter.strategy) &&
    (!filter.action || t.action === filter.action)
  )

  const inputStyle = {
    background: 'var(--bg-surface-2)',
    border: '1px solid var(--border)',
    color: 'var(--text-secondary)',
    borderRadius: 4,
    padding: '5px 10px',
    fontSize: 12,
    outline: 'none'
  }

  return (
    <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div className="section-label">Trade Log</div>
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: '4px 0 0', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>Trade History</h1>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[
          { key: 'symbol', placeholder: 'Symbol' },
          { key: 'strategy', placeholder: 'Strategy', options: ['', 'momentum', 'mean-reversion', 'breakout', 'mixed', 'stop-loss', 'take-profit', 'trailing-stop'] },
          { key: 'action', placeholder: 'Action', options: ['', 'BUY', 'SELL'] }
        ].map(f => (
          f.options ? (
            <select key={f.key} value={filter[f.key]}
              onChange={e => setFilter(p => ({ ...p, [f.key]: e.target.value }))}
              style={inputStyle}>
              {f.options.map(o => <option key={o} value={o}>{o || f.placeholder}</option>)}
            </select>
          ) : (
            <input key={f.key} value={filter[f.key]}
              onChange={e => setFilter(p => ({ ...p, [f.key]: e.target.value }))}
              placeholder={f.placeholder}
              style={{ ...inputStyle, width: 140 }} />
          )
        ))}
        {(filter.symbol || filter.strategy || filter.action) && (
          <button
            onClick={() => setFilter({ symbol: '', strategy: '', action: '' })}
            style={{ ...inputStyle, cursor: 'pointer', color: 'var(--text-muted)', background: 'transparent', border: '1px solid var(--border)' }}
          >
            Clear
          </button>
        )}
      </div>

      {loading ? (
        <div style={{ color: 'var(--text-muted)' }}>Loading trades...</div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
          No trades yet. Start the agent to begin trading.
        </div>
      ) : (
        <div className="card" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['', 'Symbol', 'Action', 'Qty', 'Price', 'P&L', 'Confidence', 'Time'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '10px 14px', color: 'var(--text-muted)', fontSize: 10, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(t => {
                const isOpen = expanded.has(t.id)
                const pnl = Number(t.pnl || 0)
                return (
                  <Fragment key={t.id}>
                    <tr
                      onClick={() => toggle(t.id)}
                      style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '10px 14px', color: 'var(--text-muted)', width: 20 }}>
                        {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-primary)', fontWeight: 700, fontSize: 12, fontFamily: 'ui-monospace, monospace' }}>{t.symbol}</td>
                      <td style={{ padding: '10px 14px' }}>
                        <span className={`badge badge-${t.action.toLowerCase()}`}>{t.action}</span>
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-secondary)', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{t.quantity}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-secondary)', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>${Number(t.price).toFixed(2)}</td>
                      <td style={{ padding: '10px 14px', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
                        {t.action === 'SELL' ? (
                          <span style={{ color: pnl >= 0 ? 'var(--bullish)' : 'var(--bearish)', fontWeight: 600 }}>
                            {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                          </span>
                        ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ width: 44, height: 3, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ width: `${(t.confidence || 0) * 100}%`, height: '100%', background: 'var(--accent)', borderRadius: 2 }} />
                          </div>
                          <span style={{ fontSize: 11, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>{((t.confidence || 0) * 100).toFixed(0)}%</span>
                        </div>
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontSize: 10, fontFamily: 'ui-monospace, monospace' }}>
                        {new Date(t.created_at.includes('T') ? t.created_at : t.created_at.replace(' ', 'T') + 'Z').toLocaleString()}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={8} style={{ padding: 0 }}>
                          <ThoughtProcess trade={t} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
