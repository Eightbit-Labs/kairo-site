import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { BarChart2, TrendingUp, ArrowUpDown, Waves, Radio } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

const STRATEGY_META = {
  momentum:        { label: 'Momentum',      icon: TrendingUp, color: 'var(--accent)',   desc: 'RSI, MACD, volume surge — rides trending moves' },
  'mean-reversion': { label: 'Mean Reversion', icon: Waves,      color: 'var(--bullish)', desc: 'Bollinger Bands, Stochastic — fades extended price moves' },
  breakout:        { label: 'Breakout',       icon: ArrowUpDown, color: 'var(--warning)', desc: 'Support/resistance, ATR — captures new high/low breakouts' }
}

function StrategyCard({ name, allTrades, signalsByStrategy }) {
  const meta = STRATEGY_META[name] || { label: name, icon: BarChart2, color: 'var(--text-secondary)', desc: '' }
  const Icon = meta.icon

  const allStratTrades = allTrades.filter(t => t.strategy === name)
  const closedTrades = allStratTrades.filter(t => t.action === 'SELL')
  const wins = closedTrades.filter(t => Number(t.pnl) > 0).length
  const winRate = closedTrades.length > 0 ? (wins / closedTrades.length * 100) : null
  const totalPnl = closedTrades.reduce((s, t) => s + Number(t.pnl || 0), 0)
  const signals = signalsByStrategy[name] || []
  const actedOn = signals.filter(s => s.acted_on).length

  const chartData = closedTrades.slice(0, 20).reverse().map((t, i) => ({
    i: i + 1,
    pnl: Number(t.pnl || 0)
  }))

  const statCell = { background: 'rgba(255,255,255,0.03)', borderRadius: 4, padding: '9px 11px' }

  return (
    <div className="card" style={{ padding: 16, flex: 1, minWidth: 270 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
        <div style={{ width: 32, height: 32, background: `color-mix(in srgb, ${meta.color} 12%, transparent)`, borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: `1px solid color-mix(in srgb, ${meta.color} 20%, transparent)` }}>
          <Icon size={15} color={meta.color} />
        </div>
        <div>
          <div style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 13 }}>{meta.label}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 2, lineHeight: 1.4 }}>{meta.desc}</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 14 }}>
        <div style={statCell}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Signals</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{signals.length}</div>
          {signals.length > 0 && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{actedOn} acted on</div>}
        </div>
        <div style={statCell}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Trades</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{allStratTrades.length}</div>
          {allStratTrades.length > 0 && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{closedTrades.length} closed</div>}
        </div>
        <div style={statCell}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Win Rate</div>
          <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2, fontVariantNumeric: 'tabular-nums', color: winRate === null ? 'var(--text-muted)' : winRate >= 50 ? 'var(--bullish)' : 'var(--bearish)' }}>
            {winRate === null ? '—' : `${winRate.toFixed(0)}%`}
          </div>
        </div>
        <div style={statCell}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Total P&L</div>
          <div style={{ fontSize: closedTrades.length > 0 ? 16 : 18, fontWeight: 700, marginTop: 2, fontVariantNumeric: 'tabular-nums', color: closedTrades.length === 0 ? 'var(--text-muted)' : totalPnl >= 0 ? 'var(--bullish)' : 'var(--bearish)' }}>
            {closedTrades.length === 0 ? '—' : `${totalPnl >= 0 ? '+' : ''}$${totalPnl.toFixed(2)}`}
          </div>
        </div>
      </div>

      {signals.length > 0 && (
        <div style={{ marginBottom: chartData.length > 1 ? 12 : 0 }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Signal breakdown</div>
          <div style={{ display: 'flex', gap: 5 }}>
            {['BUY', 'SELL', 'HOLD'].map(action => {
              const count = signals.filter(s => s.action === action).length
              if (!count) return null
              const color = action === 'BUY' ? 'var(--bullish)' : action === 'SELL' ? 'var(--bearish)' : 'var(--text-muted)'
              return (
                <div key={action} className={`badge badge-${action.toLowerCase()}`} style={{ padding: '2px 7px' }}>
                  {action} {count}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {chartData.length > 1 && (
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>P&L per trade (last {chartData.length})</div>
          <ResponsiveContainer width="100%" height={70}>
            <BarChart data={chartData} barSize={7}>
              <YAxis hide domain={['auto', 'auto']} />
              <XAxis hide />
              <Tooltip
                formatter={v => [`$${Number(v).toFixed(2)}`, 'P&L']}
                contentStyle={{ background: 'var(--bg-surface-2)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 4, fontSize: 11 }}
              />
              <Bar dataKey="pnl">
                {chartData.map((d, i) => <Cell key={i} fill={d.pnl >= 0 ? '#26a69a' : '#ef5350'} fillOpacity={0.85} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {signals.length === 0 && allStratTrades.length === 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 11, marginTop: 4 }}>
          <Radio size={11} />
          No signals yet — run a cycle to see data
        </div>
      )}
    </div>
  )
}

export default function StrategyInspector() {
  const [trades, setTrades] = useState([])
  const [signals, setSignals] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.getTrades({ limit: 200 }),
      api.getSignals({ limit: 500 })
    ]).then(([t, s]) => {
      setTrades(t.trades)
      setSignals(s.signals)
    }).catch(console.error).finally(() => setLoading(false))
  }, [])

  const signalsByStrategy = signals.reduce((acc, s) => {
    const k = s.strategy || 'unknown'
    if (!acc[k]) acc[k] = []
    acc[k].push(s)
    return acc
  }, {})

  return (
    <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div className="section-label">Strategy Inspector</div>
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: '4px 0 0', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>Strategy Performance</h1>
      </div>
      <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: 0 }}>
        Signal counts update every cycle. P&L only appears once positions are closed.
      </p>

      {loading ? (
        <div style={{ color: 'var(--text-muted)' }}>Loading strategy data...</div>
      ) : (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {['momentum', 'mean-reversion', 'breakout'].map(s => (
            <StrategyCard key={s} name={s} allTrades={trades} signalsByStrategy={signalsByStrategy} />
          ))}
        </div>
      )}
    </div>
  )
}
