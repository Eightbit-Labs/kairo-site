import { useState, useEffect, useRef } from 'react'
import { api } from '../lib/api'
import { Plus, X, AlertTriangle, Save, Download, Trash2 } from 'lucide-react'

// ---- Shared helpers ----

function FeedbackBar({ error, success, style }) {
  if (!error && !success) return null
  return error ? (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--bearish)', padding: '8px 12px', background: 'rgba(239,83,80,0.08)', border: '1px solid rgba(239,83,80,0.2)', borderRadius: 4, ...style }}>
      <AlertTriangle size={12} style={{ flexShrink: 0 }} />
      {error}
    </div>
  ) : (
    <div style={{ fontSize: 12, color: 'var(--bullish)', padding: '8px 12px', background: 'rgba(38,166,154,0.08)', border: '1px solid rgba(38,166,154,0.2)', borderRadius: 4, ...style }}>
      {success}
    </div>
  )
}

function FieldRow({ label, hint, children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>
        {label}
      </label>
      {children}
      {hint && <span style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.4 }}>{hint}</span>}
    </div>
  )
}

function NumInput({ value, onChange, min, max, step = 0.1, suffix, disabled }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <input
        type="number"
        value={value ?? ''}
        min={min} max={max} step={step}
        disabled={disabled}
        onChange={e => onChange(e.target.value)}
        style={{
          flex: 1, background: disabled ? 'var(--bg-surface)' : 'var(--bg-surface-2)',
          border: '1px solid var(--border)', borderRadius: 4,
          color: disabled ? 'var(--text-muted)' : 'var(--text-primary)',
          padding: '6px 10px', fontSize: 13, outline: 'none',
          fontVariantNumeric: 'tabular-nums', minWidth: 0
        }}
        onFocus={e => { if (!disabled) e.currentTarget.style.borderColor = 'var(--border-active)' }}
        onBlur={e => { e.currentTarget.style.borderColor = 'var(--border)' }}
      />
      {suffix && <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 28, textAlign: 'left' }}>{suffix}</span>}
    </div>
  )
}

function SaveBtn({ onClick, saving, label = 'Save', disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={saving || disabled}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '8px 18px',
        background: 'var(--accent-dim)', color: 'var(--accent)',
        border: '1px solid rgba(0,229,160,0.25)', borderRadius: 4,
        fontSize: 12, fontWeight: 600,
        cursor: saving || disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.5 : 1
      }}
    >
      <Save size={13} />
      {saving ? 'Saving…' : label}
    </button>
  )
}

// ---- Watchlist Panel ----

function SymbolRow({ symbol, price, hasPosition, onRemove, removing }) {
  const [confirmRemove, setConfirmRemove] = useState(false)
  const handle = () => {
    if (confirmRemove) onRemove(symbol)
    else { setConfirmRemove(true); setTimeout(() => setConfirmRemove(false), 3000) }
  }
  return (
    <div className="card card-hover" style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
      <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 700, fontSize: 14, color: 'var(--text-primary)', minWidth: 64 }}>
        {symbol}
      </span>
      <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums', minWidth: 72 }}>
        {price ? `$${Number(price).toFixed(2)}` : <span style={{ color: 'var(--text-muted)' }}>—</span>}
      </span>
      {hasPosition && <span className="badge badge-info">position open</span>}
      <div style={{ flex: 1 }} />
      {confirmRemove ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, color: 'var(--warning)' }}>
            {hasPosition ? 'Has open position — ' : ''}Remove?
          </span>
          <button onClick={handle} disabled={removing}
            style={{ padding: '3px 8px', background: 'rgba(239,83,80,0.12)', color: 'var(--bearish)', border: '1px solid rgba(239,83,80,0.25)', borderRadius: 4, fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
            Confirm
          </button>
          <button onClick={() => setConfirmRemove(false)}
            style={{ padding: '3px 8px', background: 'var(--bg-surface-2)', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 4, fontSize: 11, cursor: 'pointer' }}>
            Cancel
          </button>
        </div>
      ) : (
        <button onClick={handle} title={`Remove ${symbol}`}
          style={{ width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: '1px solid transparent', borderRadius: 4, color: 'var(--text-muted)', cursor: 'pointer', transition: 'color 0.1s, border-color 0.1s, background 0.1s' }}
          onMouseEnter={e => { e.currentTarget.style.color = 'var(--bearish)'; e.currentTarget.style.borderColor = 'rgba(239,83,80,0.3)'; e.currentTarget.style.background = 'rgba(239,83,80,0.08)' }}
          onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'transparent'; e.currentTarget.style.background = 'transparent' }}
        >
          <X size={13} />
        </button>
      )}
    </div>
  )
}

function WatchlistPanel({ agentStatus }) {
  const [symbols, setSymbols] = useState([])
  const [currentPrices, setCurrentPrices] = useState({})
  const [loading, setLoading] = useState(true)
  const [input, setInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const inputRef = useRef(null)

  const load = () => {
    setLoading(true); setError(null)
    api.getWatchlist()
      .then(r => { setSymbols(r.symbols); setCurrentPrices(r.currentPrices || {}) })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])
  useEffect(() => {
    if (agentStatus?.currentPrices) setCurrentPrices(p => ({ ...p, ...agentStatus.currentPrices }))
  }, [agentStatus?.currentPrices])

  const flash = msg => { setSuccess(msg); setTimeout(() => setSuccess(null), 2500) }

  const handleAdd = async () => {
    const sym = input.trim().toUpperCase().replace(/[^A-Z0-9.]/g, '')
    if (!sym) return
    if (symbols.includes(sym)) { setError(`${sym} is already on your watchlist`); return }
    setAdding(true); setError(null)
    try {
      const r = await api.addSymbol(sym)
      setSymbols(r.symbols); setInput(''); flash(`${sym} added`)
      inputRef.current?.focus()
    } catch (e) { setError(e.message) }
    finally { setAdding(false) }
  }

  const handleRemove = async sym => {
    setRemoving(sym); setError(null)
    try { const r = await api.removeSymbol(sym); setSymbols(r.symbols); flash(`${sym} removed`) }
    catch (e) { setError(e.message) }
    finally { setRemoving(null) }
  }

  const positionSymbols = new Set(
    agentStatus?.positions?.map(p => p.symbol) || []
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0, lineHeight: 1.6 }}>
        Symbols the agent monitors every cycle. Changes take effect immediately.
        Removing a symbol with an open position won't close that trade.
      </p>

      <div style={{ display: 'flex', gap: 8 }}>
        <input
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value.toUpperCase().replace(/[^A-Z0-9.]/g, ''))}
          onKeyDown={e => e.key === 'Enter' && !adding && handleAdd()}
          placeholder="Ticker — e.g. AAPL"
          maxLength={10}
          style={{
            flex: 1, background: 'var(--bg-surface-2)', border: '1px solid var(--border)',
            borderRadius: 4, color: 'var(--text-primary)', padding: '7px 12px',
            fontSize: 13, fontFamily: 'ui-monospace, monospace', fontWeight: 600, outline: 'none', letterSpacing: '0.04em'
          }}
          onFocus={e => e.currentTarget.style.borderColor = 'var(--border-active)'}
          onBlur={e => e.currentTarget.style.borderColor = 'var(--border)'}
        />
        <button onClick={handleAdd} disabled={adding || !input.trim()}
          style={{
            display: 'flex', alignItems: 'center', gap: 5, padding: '7px 14px',
            background: input.trim() ? 'var(--accent-dim)' : 'var(--bg-surface-2)',
            color: input.trim() ? 'var(--accent)' : 'var(--text-muted)',
            border: `1px solid ${input.trim() ? 'rgba(0,229,160,0.25)' : 'var(--border)'}`,
            borderRadius: 4, fontSize: 12, fontWeight: 600,
            cursor: input.trim() ? 'pointer' : 'default', transition: 'all 0.1s'
          }}>
          <Plus size={13} />{adding ? 'Adding…' : 'Add'}
        </button>
      </div>

      <FeedbackBar error={error} success={success} />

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

      {loading ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Loading watchlist…</div>
      ) : symbols.length === 0 && !error ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
          No symbols. Add one above.
        </div>
      ) : (
        <div>
          {symbols.map(sym => (
            <SymbolRow key={sym} symbol={sym} price={currentPrices[sym]}
              hasPosition={positionSymbols.has(sym)} onRemove={handleRemove} removing={removing === sym} />
          ))}
        </div>
      )}

      <div style={{ padding: '10px 12px', background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 4 }}>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>Note</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          Watchlist is stored in the database and overrides the{' '}
          <code style={{ fontFamily: 'ui-monospace, monospace', color: 'var(--accent)' }}>SYMBOLS</code>{' '}
          env variable on startup.
        </div>
      </div>
    </div>
  )
}

// ---- Risk Panel ----

function RiskPanel({ settings, onSave }) {
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  useEffect(() => {
    if (!settings) return
    setForm({
      maxPositionPct:     +(settings.max_position_pct     * 100).toFixed(1),
      stopLossPct:        +(settings.stop_loss_pct        * 100).toFixed(1),
      takeProfitPct:      +(settings.take_profit_pct      * 100).toFixed(1),
      trailingStopPct:    +(settings.trailing_stop_pct    * 100).toFixed(1),
      maxDailyDrawdownPct:+(settings.max_daily_drawdown_pct * 100).toFixed(1),
      maxOpenPositions:   settings.max_open_positions,
      stopLossCooldownMin:settings.stop_loss_cooldown_min
    })
  }, [settings])

  const set = key => val => setForm(f => ({ ...f, [key]: val }))

  const handleSave = async () => {
    setSaving(true); setError(null)
    try {
      await onSave({
        max_position_pct:       parseFloat(form.maxPositionPct)      / 100,
        stop_loss_pct:          parseFloat(form.stopLossPct)         / 100,
        take_profit_pct:        parseFloat(form.takeProfitPct)       / 100,
        trailing_stop_pct:      parseFloat(form.trailingStopPct)     / 100,
        max_daily_drawdown_pct: parseFloat(form.maxDailyDrawdownPct) / 100,
        max_open_positions:     parseInt(form.maxOpenPositions),
        stop_loss_cooldown_min: parseInt(form.stopLossCooldownMin)
      })
      setSuccess('Risk settings saved')
      setTimeout(() => setSuccess(null), 2500)
    } catch (e) { setError(e.message) }
    finally { setSaving(false) }
  }

  if (!form) return <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Loading…</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <FeedbackBar error={error} success={success} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <FieldRow label="Max Position Size" hint="Maximum % of portfolio value in a single position">
          <NumInput value={form.maxPositionPct} onChange={set('maxPositionPct')} min={1} max={100} step={1} suffix="%" />
        </FieldRow>
        <FieldRow label="Stop Loss" hint="Exit if price drops this % below entry price">
          <NumInput value={form.stopLossPct} onChange={set('stopLossPct')} min={0.1} max={50} step={0.1} suffix="%" />
        </FieldRow>
        <FieldRow label="Take Profit" hint="Auto-sell at this % gain — set 0 to disable">
          <NumInput value={form.takeProfitPct} onChange={set('takeProfitPct')} min={0} max={500} step={0.5} suffix="%" />
        </FieldRow>
        <FieldRow label="Trailing Stop" hint="Trail from high-water mark — set 0 to disable">
          <NumInput value={form.trailingStopPct} onChange={set('trailingStopPct')} min={0} max={50} step={0.5} suffix="%" />
        </FieldRow>
        <FieldRow label="Max Daily Drawdown" hint="Halt all trading if portfolio drops this much in a single day">
          <NumInput value={form.maxDailyDrawdownPct} onChange={set('maxDailyDrawdownPct')} min={1} max={100} step={1} suffix="%" />
        </FieldRow>
        <FieldRow label="Max Open Positions" hint="Maximum number of concurrent trades">
          <NumInput value={form.maxOpenPositions} onChange={set('maxOpenPositions')} min={1} max={50} step={1} />
        </FieldRow>
        <FieldRow label="Stop Loss Cooldown" hint="Block re-entry after a stop-loss fires — set 0 to disable">
          <NumInput value={form.stopLossCooldownMin} onChange={set('stopLossCooldownMin')} min={0} max={1440} step={5} suffix="min" />
        </FieldRow>
      </div>
      <SaveBtn onClick={handleSave} saving={saving} label="Save Risk Settings" />
    </div>
  )
}

// ---- Strategy Panel ----

const ALL_STRATEGIES = [
  { id: 'momentum',      label: 'Momentum',      desc: 'Follows trending price movements and RSI/MACD signals' },
  { id: 'mean-reversion',label: 'Mean Reversion', desc: 'Trades pullbacks toward moving average using Bollinger Bands' },
  { id: 'breakout',      label: 'Breakout',       desc: 'Detects range breakouts on volume confirmation' }
]

function StrategyPanel({ settings, onSave }) {
  const [enabled, setEnabled] = useState([])
  const [minConf, setMinConf] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  useEffect(() => {
    if (!settings) return
    setEnabled(settings.enabled_strategies.split(',').map(s => s.trim()).filter(Boolean))
    setMinConf((settings.min_confidence * 100).toFixed(0))
  }, [settings])

  const toggle = id => setEnabled(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  const handleSave = async () => {
    if (!enabled.length) { setError('At least one strategy must be enabled'); return }
    setSaving(true); setError(null)
    try {
      await onSave({ enabled_strategies: enabled.join(','), min_confidence: parseFloat(minConf) / 100 })
      setSuccess('Strategy settings saved')
      setTimeout(() => setSuccess(null), 2500)
    } catch (e) { setError(e.message) }
    finally { setSaving(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <FeedbackBar error={error} success={success} />

      <div>
        <div className="section-label" style={{ marginBottom: 12 }}>Active Strategies</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {ALL_STRATEGIES.map(s => (
            <label key={s.id}
              style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', padding: '10px 12px', borderRadius: 4, border: `1px solid ${enabled.includes(s.id) ? 'rgba(0,229,160,0.25)' : 'var(--border)'}`, background: enabled.includes(s.id) ? 'var(--accent-dim)' : 'var(--bg-surface)', transition: 'all 0.1s' }}>
              <input
                type="checkbox"
                checked={enabled.includes(s.id)}
                onChange={() => toggle(s.id)}
                style={{ width: 14, height: 14, marginTop: 2, accentColor: 'var(--accent)', cursor: 'pointer', flexShrink: 0 }}
              />
              <div>
                <div style={{ fontSize: 13, color: enabled.includes(s.id) ? 'var(--accent)' : 'var(--text-primary)', fontWeight: 600 }}>{s.label}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{s.desc}</div>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div>
        <div className="section-label" style={{ marginBottom: 12 }}>AI Confidence Gate</div>
        <FieldRow label="Minimum Confidence" hint="BUY/SELL signals below this threshold trigger an AI reconsideration pass before being accepted or blocked">
          <NumInput value={minConf} onChange={setMinConf} min={0} max={99} step={5} suffix="%" />
        </FieldRow>
      </div>

      <SaveBtn onClick={handleSave} saving={saving} label="Save Strategy Settings" />
    </div>
  )
}

// ---- Tools Panel ----

function ToolsPanel({ settings }) {
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(null)
  const [exportSuccess, setExportSuccess] = useState(null)

  const [resetCash, setResetCash] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [resetError, setResetError] = useState(null)
  const [resetSuccess, setResetSuccess] = useState(null)

  useEffect(() => {
    if (settings) setResetCash(settings.starting_cash)
  }, [settings])

  const handleExport = async () => {
    setExporting(true); setExportError(null); setExportSuccess(null)
    try {
      await api.exportTrades()
      setExportSuccess('Download started')
      setTimeout(() => setExportSuccess(null), 3000)
    } catch (e) { setExportError(e.message) }
    finally { setExporting(false) }
  }

  const handleReset = async () => {
    if (!confirmed) return
    setResetting(true); setResetError(null)
    try {
      await api.resetPortfolio(parseFloat(resetCash) || undefined)
      setResetSuccess(`Portfolio reset to $${(parseFloat(resetCash) || settings?.starting_cash || 10000).toLocaleString()}`)
      setConfirmed(false)
      setTimeout(() => setResetSuccess(null), 5000)
    } catch (e) { setResetError(e.message) }
    finally { setResetting(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Export */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)', marginBottom: 4 }}>Export Trade History</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.6 }}>
          Download all executed trades as a CSV file. Includes symbol, action, quantity, price, P&L, strategy, and timestamp.
        </div>
        <FeedbackBar error={exportError} success={exportSuccess} style={{ marginBottom: 12 }} />
        <button
          onClick={handleExport}
          disabled={exporting}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '8px 16px', background: 'var(--bg-surface-2)', color: 'var(--text-secondary)',
            border: '1px solid var(--border)', borderRadius: 4, fontSize: 12, fontWeight: 600,
            cursor: exporting ? 'default' : 'pointer'
          }}
        >
          <Download size={13} />
          {exporting ? 'Preparing…' : 'Download trades.csv'}
        </button>
      </div>

      {/* Reset */}
      <div className="card" style={{ padding: 20, border: '1px solid rgba(239,83,80,0.25)' }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--bearish)', marginBottom: 4 }}>Reset Paper Portfolio</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.6 }}>
          Closes all open positions and resets cash to the starting amount. Trade history is preserved and the reset is logged.
        </div>
        <FeedbackBar error={resetError} success={resetSuccess} style={{ marginBottom: 12 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <FieldRow label="Starting Cash" hint="Cash balance after the reset">
            <NumInput value={resetCash} onChange={setResetCash} min={100} max={10000000} step={1000} suffix="USD" />
          </FieldRow>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: 'var(--text-secondary)', userSelect: 'none' }}>
            <input
              type="checkbox"
              checked={confirmed}
              onChange={e => setConfirmed(e.target.checked)}
              style={{ accentColor: 'var(--bearish)', cursor: 'pointer', width: 14, height: 14 }}
            />
            I understand this will close all open positions
          </label>
          <div>
            <button
              onClick={handleReset}
              disabled={!confirmed || resetting}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 16px',
                background: confirmed ? 'rgba(239,83,80,0.12)' : 'var(--bg-surface-2)',
                color: confirmed ? 'var(--bearish)' : 'var(--text-muted)',
                border: `1px solid ${confirmed ? 'rgba(239,83,80,0.3)' : 'var(--border)'}`,
                borderRadius: 4, fontSize: 12, fontWeight: 600,
                cursor: confirmed && !resetting ? 'pointer' : 'default'
              }}
            >
              <Trash2 size={13} />
              {resetting ? 'Resetting…' : 'Reset Portfolio'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ---- Main Settings Page ----

const TABS = [
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'risk',      label: 'Risk' },
  { id: 'strategy',  label: 'Strategy' },
  { id: 'tools',     label: 'Tools' }
]

export default function Settings({ agentStatus }) {
  const [tab, setTab] = useState('watchlist')
  const [settings, setSettings] = useState(null)
  const [loadErr, setLoadErr] = useState(null)

  useEffect(() => {
    api.getSettings()
      .then(setSettings)
      .catch(e => setLoadErr(e.message))
  }, [])

  const handleSave = async patch => {
    const updated = await api.updateSettings(patch)
    setSettings(updated)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      {/* Header */}
      <div style={{ padding: '20px 24px 0', borderBottom: '1px solid var(--border)' }}>
        <div style={{ maxWidth: 720, marginBottom: 16 }}>
          <div className="section-label">Configuration</div>
          <h1 style={{ fontSize: 18, fontWeight: 700, margin: '4px 0 0', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
            Settings
          </h1>
          {loadErr && (
            <div style={{ marginTop: 8 }}>
              <FeedbackBar error={loadErr} />
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 0 }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{
                padding: '8px 16px', background: 'none', border: 'none',
                borderBottom: tab === t.id ? '2px solid var(--accent)' : '2px solid transparent',
                color: tab === t.id ? 'var(--accent)' : 'var(--text-muted)',
                cursor: 'pointer', fontSize: 12, fontWeight: tab === t.id ? 600 : 400,
                transition: 'color 0.1s', marginBottom: -1
              }}
              onMouseEnter={e => { if (tab !== t.id) e.currentTarget.style.color = 'var(--text-secondary)' }}
              onMouseLeave={e => { if (tab !== t.id) e.currentTarget.style.color = 'var(--text-muted)' }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Panel */}
      {tab === 'watchlist' && (
        <div style={{ padding: '20px 24px', maxWidth: 720 }}>
          <WatchlistPanel agentStatus={agentStatus} />
        </div>
      )}
      {tab === 'risk' && (
        <div style={{ padding: '20px 24px', maxWidth: 640 }}>
          <RiskPanel settings={settings} onSave={handleSave} />
        </div>
      )}
      {tab === 'strategy' && (
        <div style={{ padding: '20px 24px', maxWidth: 520 }}>
          <StrategyPanel settings={settings} onSave={handleSave} />
        </div>
      )}
      {tab === 'tools' && (
        <div style={{ padding: '20px 24px', maxWidth: 560 }}>
          <ToolsPanel settings={settings} />
        </div>
      )}
    </div>
  )
}
