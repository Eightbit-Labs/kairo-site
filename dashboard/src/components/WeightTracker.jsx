import { useState, useEffect } from 'react'
import { Brain, RefreshCw, TrendingUp, TrendingDown, Minus, Clock, CheckCircle2 } from 'lucide-react'
import { api } from '../lib/api'

const WEIGHT_MIN = 0.3
const WEIGHT_MAX = 2.0
const WEIGHT_RANGE = WEIGHT_MAX - WEIGHT_MIN

const REGIME_COLORS = {
  trending: 'var(--accent)',
  ranging:  '#9c27b0',
  volatile: 'var(--warning)',
  neutral:  'var(--text-muted)'
}

const REGIME_LABELS = {
  trending: 'Trending',
  ranging:  'Ranging',
  volatile: 'Volatile',
  neutral:  'Neutral'
}

const STRAT_LABELS = {
  momentum:         'MOMENTUM',
  'mean-reversion': 'MEAN REV',
  breakout:         'BREAKOUT'
}

function WeightBar({ defaultWeight, learnedWeight, isActive }) {
  const defaultPct = ((defaultWeight - WEIGHT_MIN) / WEIGHT_RANGE) * 100
  const learnedPct = ((learnedWeight - WEIGHT_MIN) / WEIGHT_RANGE) * 100

  let barColor = 'var(--text-muted)'
  if (isActive) {
    if (learnedWeight > defaultWeight + 0.01)      barColor = 'var(--bullish)'
    else if (learnedWeight < defaultWeight - 0.01) barColor = 'var(--bearish)'
    else                                            barColor = 'var(--accent)'
  }

  return (
    <div style={{ position: 'relative', width: 80, height: 4, background: 'var(--bg-surface-2)', borderRadius: 2, flexShrink: 0 }}>
      <div style={{
        position: 'absolute', left: 0, width: `${Math.max(learnedPct, 2)}%`,
        height: '100%', background: barColor, borderRadius: 2,
        opacity: isActive ? 1 : 0.35, transition: 'width 0.4s ease'
      }} />
      {/* Default weight marker (vertical tick) */}
      <div style={{
        position: 'absolute', left: `${defaultPct}%`, top: -3,
        width: 2, height: 10, background: 'var(--text-secondary)',
        borderRadius: 1, transform: 'translateX(-50%)'
      }} />
    </div>
  )
}

function StrategyRow({ row }) {
  const delta = row.learnedWeight - row.defaultWeight
  const absDelta = Math.abs(delta)
  let deltaColor = 'var(--text-muted)'
  let DeltaIcon = Minus
  if (row.isActive) {
    if (delta > 0.01)       { deltaColor = 'var(--bullish)';  DeltaIcon = TrendingUp }
    else if (delta < -0.01) { deltaColor = 'var(--bearish)';  DeltaIcon = TrendingDown }
    else                    { deltaColor = 'var(--accent)';    DeltaIcon = Minus }
  }

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '7px 0', borderBottom: '1px solid var(--border)', fontSize: 12
    }}>
      {/* Strategy */}
      <div style={{ width: 68, flexShrink: 0 }}>
        <span className="badge badge-info" style={{ fontSize: 9, letterSpacing: '0.08em' }}>
          {STRAT_LABELS[row.strategy] || row.strategy.toUpperCase()}
        </span>
      </div>

      {/* Bar */}
      <WeightBar defaultWeight={row.defaultWeight} learnedWeight={row.learnedWeight} isActive={row.isActive} />

      {/* Default → Learned */}
      <div style={{ width: 110, display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0, fontFamily: 'monospace' }}>
        <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{row.defaultWeight.toFixed(2)}</span>
        <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>→</span>
        <span style={{
          color: row.isActive ? 'var(--text-primary)' : 'var(--text-muted)',
          fontWeight: row.isActive ? 600 : 400, fontSize: 11
        }}>
          {row.learnedWeight.toFixed(2)}
        </span>
        {row.isActive && absDelta > 0.01 && (
          <span style={{ color: deltaColor, fontSize: 10, display: 'flex', alignItems: 'center', gap: 1 }}>
            <DeltaIcon size={10} />
            {absDelta.toFixed(2)}
          </span>
        )}
      </div>

      {/* Trade count / warm-up */}
      <div style={{ width: 72, flexShrink: 0 }}>
        {row.isActive ? (
          <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>{row.tradeCount} trades</span>
        ) : (
          <span style={{ color: 'var(--accent)', fontSize: 10, display: 'flex', alignItems: 'center', gap: 3 }}>
            <Clock size={10} />
            {row.tradeCount}/10
          </span>
        )}
      </div>

      {/* Win rate */}
      <div style={{ width: 44, flexShrink: 0, fontFamily: 'monospace', fontSize: 11 }}>
        {row.winRate != null ? (
          <span style={{ color: row.winRate >= 0.5 ? 'var(--bullish)' : 'var(--bearish)' }}>
            {(row.winRate * 100).toFixed(0)}%
          </span>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>—</span>
        )}
      </div>

      {/* P&L */}
      <div style={{ flex: 1, textAlign: 'right', fontFamily: 'monospace', fontSize: 11 }}>
        {row.tradeCount > 0 ? (
          <span style={{ color: row.totalPnl >= 0 ? 'var(--bullish)' : 'var(--bearish)' }}>
            {row.totalPnl >= 0 ? '+' : ''}${row.totalPnl.toFixed(2)}
          </span>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>—</span>
        )}
      </div>

      {/* Active indicator */}
      <div style={{ width: 18, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
        {row.isActive
          ? <CheckCircle2 size={13} color="var(--bullish)" />
          : <Clock size={13} color="var(--text-muted)" />}
      </div>
    </div>
  )
}

function RegimeCard({ regime, rows }) {
  const active = rows.filter(r => r.isActive).length
  const color  = REGIME_COLORS[regime]

  return (
    <div className="card" style={{ padding: '16px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
          <span style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: 13 }}>
            {REGIME_LABELS[regime]}
          </span>
        </div>
        <span style={{ fontSize: 10, color: active > 0 ? 'var(--bullish)' : 'var(--text-muted)' }}>
          {active}/3 active
        </span>
      </div>

      {/* Column headers */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingBottom: 5, borderBottom: '1px solid var(--border)', marginBottom: 2 }}>
        <div style={{ width: 68, flexShrink: 0 }}><span className="section-label">STRATEGY</span></div>
        <div style={{ width: 80, flexShrink: 0 }}><span className="section-label">WEIGHT BAR</span></div>
        <div style={{ width: 110, flexShrink: 0 }}><span className="section-label">DEFAULT → LEARNED</span></div>
        <div style={{ width: 72, flexShrink: 0 }}><span className="section-label">TRADES</span></div>
        <div style={{ width: 44, flexShrink: 0 }}><span className="section-label">WIN %</span></div>
        <div style={{ flex: 1, textAlign: 'right' }}><span className="section-label">P&amp;L</span></div>
        <div style={{ width: 18, flexShrink: 0 }} />
      </div>

      {rows.map(row => <StrategyRow key={row.strategy} row={row} />)}
    </div>
  )
}

function SummaryCard({ label, value, sub, color }) {
  return (
    <div className="card" style={{ padding: '14px 16px', flex: 1 }}>
      <div className="section-label" style={{ marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: color || 'var(--text-primary)', fontFamily: 'monospace', lineHeight: 1 }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

const REGIMES = ['trending', 'ranging', 'volatile', 'neutral']

export default function WeightTracker() {
  const [weights, setWeights]       = useState([])
  const [loading, setLoading]       = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt]   = useState(null)

  function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true)
    api.getWeights()
      .then(r => { setWeights(r.weights); setUpdatedAt(new Date()) })
      .catch(console.error)
      .finally(() => { setLoading(false); setRefreshing(false) })
  }

  useEffect(() => { load() }, [])

  const activeCells  = weights.filter(w => w.isActive).length
  const warmingCells = weights.filter(w => !w.isActive)
  const bestProgress = warmingCells.length > 0
    ? Math.max(...warmingCells.map(w => w.tradeCount))
    : null
  const totalTrades  = weights.reduce((s, w) => s + w.tradeCount, 0)
  const totalPnl     = weights.reduce((s, w) => s + w.totalPnl, 0)
  const ratedRows    = weights.filter(w => w.winRate != null)
  const avgWinRate   = ratedRows.length > 0
    ? ratedRows.reduce((s, w) => s + w.winRate, 0) / ratedRows.length
    : null

  if (loading) return (
    <div style={{ padding: 24, color: 'var(--text-muted)', fontSize: 13 }}>Loading…</div>
  )

  return (
    <div style={{ padding: 24, maxWidth: 980 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Brain size={18} color="var(--accent)" />
          <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>Strategy Weight Evolution</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {updatedAt && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Updated {updatedAt.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={() => load(true)}
            disabled={refreshing}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '5px 10px', borderRadius: 4,
              border: '1px solid var(--border)', background: 'transparent',
              color: 'var(--text-secondary)', cursor: refreshing ? 'not-allowed' : 'pointer', fontSize: 12
            }}
          >
            <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary stats */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
        <SummaryCard
          label="ACTIVE CELLS"
          value={`${activeCells}/12`}
          sub={
            bestProgress != null
              ? `closest cell: ${bestProgress}/10 trades to activate`
              : 'all cells active'
          }
          color={activeCells > 0 ? 'var(--accent)' : 'var(--text-muted)'}
        />
        <SummaryCard
          label="ATTRIBUTED TRADES"
          value={totalTrades}
          sub="across all strategies &amp; regimes"
        />
        <SummaryCard
          label="AVG WIN RATE"
          value={avgWinRate != null ? `${(avgWinRate * 100).toFixed(1)}%` : '—'}
          color={avgWinRate != null ? (avgWinRate >= 0.5 ? 'var(--bullish)' : 'var(--bearish)') : undefined}
        />
        <SummaryCard
          label="TOTAL ATTRIBUTED P&amp;L"
          value={totalTrades > 0 ? `${totalPnl >= 0 ? '+' : ''}$${totalPnl.toFixed(2)}` : '—'}
          color={totalPnl > 0 ? 'var(--bullish)' : totalPnl < 0 ? 'var(--bearish)' : undefined}
        />
      </div>

      {/* Legend */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap',
        marginBottom: 16, padding: '8px 14px',
        background: 'var(--bg-surface)', borderRadius: 4,
        fontSize: 11, color: 'var(--text-muted)'
      }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <div style={{ width: 14, height: 3, background: 'var(--bullish)', borderRadius: 2 }} />
          Weight increased
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <div style={{ width: 14, height: 3, background: 'var(--bearish)', borderRadius: 2 }} />
          Weight decreased
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <div style={{ width: 2, height: 9, background: 'var(--text-secondary)', borderRadius: 1 }} />
          Default position
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <Clock size={10} />
          Warming up (&lt;10 trades)
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <CheckCircle2 size={10} color="var(--bullish)" />
          Learning active
        </span>
      </div>

      {/* Regime cards — 2×2 grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        {REGIMES.map(regime => (
          <RegimeCard
            key={regime}
            regime={regime}
            rows={weights.filter(w => w.regime === regime)}
          />
        ))}
      </div>

      {activeCells === 0 && totalTrades === 0 && (
        <div style={{
          marginTop: 20, padding: '14px 18px',
          background: 'var(--bg-surface)', borderRadius: 4,
          color: 'var(--text-muted)', fontSize: 12, textAlign: 'center'
        }}>
          No trades attributed yet. Weights adapt automatically as the agent completes trades — each (strategy, regime) cell activates after 10 trades.
        </div>
      )}
    </div>
  )
}
