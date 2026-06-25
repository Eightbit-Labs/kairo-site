import { useEffect, useState, useRef } from 'react'
import { api } from '../lib/api'
import { Plus, X, TrendingUp, TrendingDown, Minus, AlertTriangle } from 'lucide-react'

function SymbolRow({ symbol, price, hasPosition, onRemove, removing }) {
  const [confirmRemove, setConfirmRemove] = useState(false)

  const handleRemoveClick = () => {
    if (confirmRemove) {
      onRemove(symbol)
    } else {
      setConfirmRemove(true)
      setTimeout(() => setConfirmRemove(false), 3000)
    }
  }

  return (
    <div
      className="card card-hover"
      style={{
        padding: '12px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        marginBottom: 4
      }}
    >
      {/* Symbol */}
      <span style={{
        fontFamily: 'ui-monospace, monospace',
        fontWeight: 700,
        fontSize: 14,
        color: 'var(--text-primary)',
        minWidth: 64
      }}>
        {symbol}
      </span>

      {/* Price */}
      <span style={{
        fontSize: 13,
        color: 'var(--text-secondary)',
        fontVariantNumeric: 'tabular-nums',
        minWidth: 72
      }}>
        {price ? `$${Number(price).toFixed(2)}` : <span style={{ color: 'var(--text-muted)' }}>—</span>}
      </span>

      {/* Position badge */}
      {hasPosition && (
        <span className="badge badge-info">position open</span>
      )}

      <div style={{ flex: 1 }} />

      {/* Remove */}
      {confirmRemove ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, color: 'var(--warning)' }}>
            {hasPosition ? 'Has open position — ' : ''}Remove?
          </span>
          <button
            onClick={handleRemoveClick}
            disabled={removing}
            style={{
              padding: '3px 8px',
              background: 'rgba(239,83,80,0.12)',
              color: 'var(--bearish)',
              border: '1px solid rgba(239,83,80,0.25)',
              borderRadius: 4,
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Confirm
          </button>
          <button
            onClick={() => setConfirmRemove(false)}
            style={{
              padding: '3px 8px',
              background: 'var(--bg-surface-2)',
              color: 'var(--text-muted)',
              border: '1px solid var(--border)',
              borderRadius: 4,
              fontSize: 11,
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          onClick={handleRemoveClick}
          title={`Remove ${symbol}`}
          style={{
            width: 26, height: 26,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'transparent',
            border: '1px solid transparent',
            borderRadius: 4,
            color: 'var(--text-muted)',
            cursor: 'pointer',
            transition: 'color 0.1s, border-color 0.1s, background 0.1s'
          }}
          onMouseEnter={e => {
            e.currentTarget.style.color = 'var(--bearish)'
            e.currentTarget.style.borderColor = 'rgba(239,83,80,0.3)'
            e.currentTarget.style.background = 'rgba(239,83,80,0.08)'
          }}
          onMouseLeave={e => {
            e.currentTarget.style.color = 'var(--text-muted)'
            e.currentTarget.style.borderColor = 'transparent'
            e.currentTarget.style.background = 'transparent'
          }}
        >
          <X size={13} />
        </button>
      )}
    </div>
  )
}

export default function Watchlist({ agentStatus }) {
  const [symbols, setSymbols] = useState([])
  const [currentPrices, setCurrentPrices] = useState({})
  const [loading, setLoading] = useState(true)
  const [input, setInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [error, setError] = useState(null)
  const [successMsg, setSuccessMsg] = useState(null)
  const inputRef = useRef(null)

  const loadWatchlist = () => {
    setLoading(true)
    setError(null)
    api.getWatchlist()
      .then(r => {
        if (!Array.isArray(r.symbols)) throw new Error('Server returned unexpected data')
        setSymbols(r.symbols)
        setCurrentPrices(r.currentPrices || {})
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadWatchlist() }, [])

  // Merge live prices from agent status
  useEffect(() => {
    if (agentStatus?.currentPrices) {
      setCurrentPrices(prev => ({ ...prev, ...agentStatus.currentPrices }))
    }
  }, [agentStatus?.currentPrices])

  const showSuccess = (msg) => {
    setSuccessMsg(msg)
    setTimeout(() => setSuccessMsg(null), 2500)
  }

  const handleAdd = async () => {
    const sym = input.trim().toUpperCase().replace(/[^A-Z0-9.]/g, '')
    if (!sym) return

    // Client-side duplicate check — gives a clear message without a round-trip
    if (symbols.includes(sym)) {
      setError(`${sym} is already on your watchlist`)
      return
    }

    setAdding(true)
    setError(null)
    try {
      const r = await api.addSymbol(sym)
      if (!r.symbols) throw new Error('Unexpected response from server')
      setSymbols(r.symbols)
      setInput('')
      showSuccess(`${sym} added to watchlist`)
      inputRef.current?.focus()
    } catch (e) {
      setError(e.message)
    } finally {
      setAdding(false)
    }
  }

  const handleRemove = async (sym) => {
    setRemoving(sym)
    setError(null)
    try {
      const r = await api.removeSymbol(sym)
      setSymbols(r.symbols)
      showSuccess(`${sym} removed`)
    } catch (e) {
      setError(e.message)
    } finally {
      setRemoving(null)
    }
  }

  const openPositionSymbols = new Set(
    (agentStatus?.currentPrices ? Object.keys(agentStatus.currentPrices) : [])
  )

  // Use positions from agentStatus if available — fallback to empty
  const positionSymbols = new Set()

  return (
    <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 640 }}>
      <div>
        <div className="section-label">Watchlist</div>
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: '4px 0 0', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
          Symbol Watchlist
        </h1>
      </div>

      <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0, lineHeight: 1.6 }}>
        Symbols the agent monitors every cycle. Changes take effect immediately — no restart required.
        Removing a symbol with an open position won't close that trade.
      </p>

      {/* Add symbol */}
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value.toUpperCase().replace(/[^A-Z0-9.]/g, ''))}
          onKeyDown={e => e.key === 'Enter' && !adding && handleAdd()}
          placeholder="Ticker — e.g. AAPL"
          maxLength={10}
          style={{
            flex: 1,
            background: 'var(--bg-surface-2)',
            border: '1px solid var(--border)',
            borderRadius: 4,
            color: 'var(--text-primary)',
            padding: '7px 12px',
            fontSize: 13,
            fontFamily: 'ui-monospace, monospace',
            fontWeight: 600,
            outline: 'none',
            letterSpacing: '0.04em'
          }}
          onFocus={e => e.currentTarget.style.borderColor = 'var(--border-active)'}
          onBlur={e => e.currentTarget.style.borderColor = 'var(--border)'}
        />
        <button
          onClick={handleAdd}
          disabled={adding || !input.trim()}
          style={{
            display: 'flex', alignItems: 'center', gap: 5,
            padding: '7px 14px',
            background: input.trim() ? 'var(--accent-dim)' : 'var(--bg-surface-2)',
            color: input.trim() ? 'var(--accent)' : 'var(--text-muted)',
            border: `1px solid ${input.trim() ? 'rgba(0,229,160,0.25)' : 'var(--border)'}`,
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 600,
            cursor: input.trim() ? 'pointer' : 'default',
            transition: 'all 0.1s'
          }}
        >
          <Plus size={13} />
          {adding ? 'Adding…' : 'Add'}
        </button>
      </div>

      {/* Feedback */}
      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--bearish)', padding: '8px 12px', background: 'rgba(239,83,80,0.08)', border: '1px solid rgba(239,83,80,0.2)', borderRadius: 4 }}>
          <AlertTriangle size={12} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{error}</span>
          {!symbols.length && (
            <button
              onClick={loadWatchlist}
              style={{ padding: '2px 8px', background: 'transparent', border: '1px solid rgba(239,83,80,0.3)', borderRadius: 3, color: 'var(--bearish)', fontSize: 11, cursor: 'pointer' }}
            >
              Retry
            </button>
          )}
        </div>
      )}
      {successMsg && (
        <div style={{ fontSize: 12, color: 'var(--bullish)', padding: '8px 12px', background: 'rgba(38,166,154,0.08)', border: '1px solid rgba(38,166,154,0.2)', borderRadius: 4 }}>
          {successMsg}
        </div>
      )}

      {/* Count */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          {symbols.length} / 50 symbols
        </span>
        {agentStatus?.status === 'running' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div className="live-dot" />
            <span style={{ fontSize: 11, color: 'var(--bullish)' }}>Agent monitoring live</span>
          </div>
        )}
      </div>

      {/* Symbol list */}
      {loading ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Loading watchlist…</div>
      ) : !loading && symbols.length === 0 && !error ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
          No symbols on the watchlist. Add one above.
        </div>
      ) : (
        <div>
          {symbols.map(sym => (
            <SymbolRow
              key={sym}
              symbol={sym}
              price={currentPrices[sym]}
              hasPosition={positionSymbols.has(sym)}
              onRemove={handleRemove}
              removing={removing === sym}
            />
          ))}
        </div>
      )}

      {/* Env note */}
      <div style={{ marginTop: 4, padding: '10px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 4 }}>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>Note</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          Watchlist is stored in the database and overrides the <code style={{ fontFamily: 'ui-monospace, monospace', color: 'var(--accent)' }}>SYMBOLS</code> env variable.
          Initial load seeds from <code style={{ fontFamily: 'ui-monospace, monospace', color: 'var(--accent)' }}>.env</code> if no watchlist has been saved yet.
        </div>
      </div>
    </div>
  )
}
