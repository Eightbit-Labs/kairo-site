import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { TrendingUp, TrendingDown, DollarSign, Target, Activity, Layers } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'

function StatCard({ label, value, sub, icon: Icon, positive, neutral }) {
  const color = neutral ? 'var(--text-primary)' : positive ? 'var(--bullish)' : positive === false ? 'var(--bearish)' : 'var(--text-primary)'
  return (
    <div className="card card-hover" style={{ padding: '14px 16px', flex: 1, minWidth: 150 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{label}</span>
        {Icon && <Icon size={13} color="var(--text-muted)" />}
      </div>
      <div style={{ fontSize: 20, fontWeight: 700, color, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{sub}</div>}
    </div>
  )
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--bg-surface-2)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 4, padding: '8px 12px', fontSize: 11 }}>
      <div style={{ color: 'var(--text-muted)', marginBottom: 3 }}>{label}</div>
      <div style={{ color: 'var(--accent)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>${Number(payload[0].value).toFixed(2)}</div>
    </div>
  )
}

export default function Overview({ agentStatus, livePortfolio, liveTrade, onOpenChart }) {
  const [portfolio, setPortfolio] = useState([])
  const [positions, setPositions] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [startingCash, setStartingCash] = useState(10000)

  useEffect(() => {
    Promise.all([
      api.getPortfolioHistory(300),
      api.getPositions(),
      api.getTradeStats()
    ]).then(([ph, pos, st]) => {
      setPortfolio(ph.history.reverse())
      setStartingCash(ph.startingCash || 10000)
      setPositions(pos.positions)
      setStats(st.overall)
    }).catch(console.error).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!liveTrade) return
    api.getPositions().then(pos => setPositions(pos.positions)).catch(() => {})
  }, [liveTrade])

  useEffect(() => {
    const t = setInterval(() => {
      api.getPositions().then(pos => setPositions(pos.positions)).catch(() => {})
    }, 30000)
    return () => clearInterval(t)
  }, [])

  const norm = (src) => src ? {
    total_value:    src.total_value    ?? src.totalValue    ?? 0,
    cash_balance:   src.cash_balance   ?? src.cashBalance   ?? 0,
    invested_value: src.invested_value ?? src.investedValue ?? 0
  } : null

  const latest = norm(livePortfolio || portfolio[portfolio.length - 1])
  const totalPnl = latest ? latest.total_value - startingCash : 0
  const pnlPct = latest ? (totalPnl / startingCash) * 100 : 0
  const winRate = stats?.total_trades > 0 ? (stats.winning_trades / stats.total_trades * 100) : 0

  // Day-over-day change: current value vs the previous day's close (the last
  // snapshot taken before today began). This matches the chart, whose right
  // edge sits at today's value relative to where it ended yesterday.
  const dayChange = (() => {
    if (!portfolio.length || !latest) return null
    const now = new Date()
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const priorSnaps = portfolio.filter(p => {
      const t = new Date(p.created_at.replace(' ', 'T') + 'Z').getTime()
      return t < todayMidnight.getTime()
    })
    if (!priorSnaps.length) return null
    const prevClose = priorSnaps[priorSnaps.length - 1].total_value
    const pnl = latest.total_value - prevClose
    const pct = prevClose > 0 ? (pnl / prevClose) * 100 : 0
    return { pnl, pct }
  })()

  const chartData = portfolio.map(p => ({
    time: new Date(p.created_at.replace(' ', 'T') + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    value: p.total_value
  }))

  if (loading) {
    return <div style={{ padding: 24, color: 'var(--text-muted)' }}>Loading portfolio data...</div>
  }

  return (
    <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div className="section-label">Overview</div>
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: '4px 0 0', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>Portfolio Dashboard</h1>
      </div>

      {/* Stats row */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <StatCard
          label="Total Value" icon={DollarSign}
          value={latest ? `$${Number(latest.total_value).toFixed(2)}` : '—'}
          sub={`Cash: $${latest ? Number(latest.cash_balance).toFixed(2) : '—'}`}
          neutral
        />
        <StatCard
          label="Total P&L" icon={totalPnl >= 0 ? TrendingUp : TrendingDown}
          value={latest ? `${totalPnl >= 0 ? '+' : ''}$${totalPnl.toFixed(2)}` : '—'}
          sub={`${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%`}
          positive={totalPnl >= 0}
        />
        <StatCard
          label="Win Rate" icon={Target}
          value={stats?.total_trades > 0 ? `${winRate.toFixed(1)}%` : '—'}
          sub={`${stats?.winning_trades || 0} / ${stats?.total_trades || 0} trades`}
          positive={winRate >= 50}
        />
        <StatCard
          label="Open Positions" icon={Layers}
          value={positions.length}
          sub={`Invested: $${latest ? Number(latest.invested_value).toFixed(2) : '0.00'}`}
          neutral
        />
        <StatCard
          label="vs Yesterday" icon={dayChange ? (dayChange.pnl >= 0 ? TrendingUp : TrendingDown) : Activity}
          value={dayChange ? `${dayChange.pnl >= 0 ? '+' : ''}$${dayChange.pnl.toFixed(2)}` : '—'}
          sub={dayChange ? `${dayChange.pct >= 0 ? '+' : ''}${dayChange.pct.toFixed(2)}%` : 'no data'}
          positive={dayChange ? dayChange.pnl >= 0 : undefined}
          neutral={!dayChange}
        />
        <StatCard
          label="Best Trade" icon={Activity}
          value={stats?.best_trade != null ? `$${Number(stats.best_trade).toFixed(2)}` : '—'}
          sub={`Worst: ${stats?.worst_trade != null ? `$${Number(stats.worst_trade).toFixed(2)}` : '—'}`}
          positive={stats?.best_trade > 0}
        />
      </div>

      {/* Portfolio chart */}
      <div className="card" style={{ padding: '16px 16px 10px' }}>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 14, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Portfolio Value</div>
        {chartData.length > 1 ? (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartData}>
              <CartesianGrid stroke="rgba(255,255,255,0.04)" vertical={false} />
              <XAxis dataKey="time" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={v => `$${v.toFixed(0)}`} domain={['auto', 'auto']} width={56} />
              <Tooltip content={<CustomTooltip />} />
              <Line type="monotone" dataKey="value" stroke="var(--accent)" strokeWidth={1.5} dot={false} activeDot={{ r: 3, fill: 'var(--accent)' }} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
            No portfolio history yet — run the agent to start tracking
          </div>
        )}
      </div>

      {/* Open positions table */}
      {(() => {
        const prices = agentStatus?.currentPrices || {}
        const rows = (positions || []).map(p => {
          const cur = prices[p.symbol] || null
          const cost = p.quantity * p.avg_price
          const value = cur ? p.quantity * cur : null
          const pnlDollar = value !== null ? value - cost : null
          const pnlPct = pnlDollar !== null ? (pnlDollar / cost) * 100 : null
          const pnlColor = pnlDollar === null
            ? 'var(--text-muted)'
            : pnlDollar > 0 ? 'var(--bullish)' : pnlDollar < 0 ? 'var(--bearish)' : 'var(--text-secondary)'
          const msHeld = Date.now() - new Date(p.opened_at.replace(' ', 'T') + 'Z').getTime()
          const daysHeld = Math.floor(msHeld / 86400000)
          const heldStr = daysHeld === 0 ? 'Today' : daysHeld === 1 ? '1d' : `${daysHeld}d`
          return { ...p, cur, cost, value, pnlDollar, pnlPct, pnlColor, heldStr }
        })

        const totalCost = rows.reduce((s, r) => s + r.cost, 0)
        const totalValue = rows.reduce((s, r) => s + (r.value ?? r.cost), 0)
        const totalPnlPos = totalValue - totalCost
        const totalPnlPct = totalCost > 0 ? (totalPnlPos / totalCost) * 100 : 0
        const totalColor = totalPnlPos > 0 ? 'var(--bullish)' : totalPnlPos < 0 ? 'var(--bearish)' : 'var(--text-secondary)'

        const th = (label) => (
          <th key={label} style={{ textAlign: 'left', padding: '6px 16px', color: 'var(--text-muted)', fontSize: 10, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.08em', whiteSpace: 'nowrap' }}>{label}</th>
        )

        return (
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600, padding: '12px 16px 0', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Open Positions ({rows.length})
            </div>
            {rows.length === 0 ? (
              <div style={{ padding: '20px 16px', color: 'var(--text-muted)', fontSize: 12 }}>
                No open positions — agent will appear here when a position is entered
              </div>
            ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginTop: 8 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    {['Symbol', 'Qty', 'Avg Price', 'Current', 'Cost Basis', 'Mkt Value', 'P&L', 'Stop / TP', 'Held'].map(th)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(p => (
                    <tr
                      key={p.symbol}
                      style={{ borderBottom: '1px solid var(--border)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      {/* Symbol + strategy */}
                      <td style={{ padding: '10px 16px', whiteSpace: 'nowrap' }}>
                        <span
                          onClick={() => onOpenChart?.(p.symbol)}
                          title={`Open ${p.symbol} chart`}
                          style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 700, color: 'var(--accent)', fontSize: 13, cursor: 'pointer', textDecoration: 'none' }}
                          onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                          onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}
                        >
                          {p.symbol}
                        </span>
                        <span className="badge badge-info" style={{ marginTop: 3 }}>{p.strategy || 'agent'}</span>
                      </td>

                      {/* Qty */}
                      <td style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>{p.quantity}</td>

                      {/* Avg Price */}
                      <td style={{ padding: '10px 16px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                        ${Number(p.avg_price).toFixed(2)}
                      </td>

                      {/* Current Price */}
                      <td style={{ padding: '10px 16px', fontVariantNumeric: 'tabular-nums' }}>
                        {p.cur ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <span style={{ color: p.pnlColor, fontWeight: 600 }}>${Number(p.cur).toFixed(2)}</span>
                            <span style={{ fontSize: 10, color: p.pnlColor }}>
                              {p.pnlDollar > 0 ? '▲' : p.pnlDollar < 0 ? '▼' : ''}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>

                      {/* Cost Basis */}
                      <td style={{ padding: '10px 16px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        ${p.cost.toFixed(2)}
                      </td>

                      {/* Market Value */}
                      <td style={{ padding: '10px 16px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {p.value !== null
                          ? <span style={{ color: p.pnlColor }}>${p.value.toFixed(2)}</span>
                          : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>

                      {/* P&L */}
                      <td style={{ padding: '10px 16px', whiteSpace: 'nowrap' }}>
                        {p.pnlDollar !== null ? (
                          <div>
                            <div style={{ color: p.pnlColor, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                              {p.pnlDollar >= 0 ? '+' : ''}${p.pnlDollar.toFixed(2)}
                            </div>
                            <div style={{ color: p.pnlColor, fontSize: 10, fontVariantNumeric: 'tabular-nums', marginTop: 1 }}>
                              {p.pnlPct >= 0 ? '+' : ''}{p.pnlPct.toFixed(2)}%
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>

                      {/* Stop / TP */}
                      <td style={{ padding: '10px 16px', whiteSpace: 'nowrap' }}>
                        {p.stop_loss ? (
                          <div style={{ color: 'var(--bearish)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
                            ▼ ${Number(p.stop_loss).toFixed(2)}
                          </div>
                        ) : null}
                        {p.take_profit ? (
                          <div style={{ color: 'var(--bullish)', fontSize: 11, fontVariantNumeric: 'tabular-nums', marginTop: p.stop_loss ? 2 : 0 }}>
                            ▲ ${Number(p.take_profit).toFixed(2)}
                          </div>
                        ) : null}
                        {!p.stop_loss && !p.take_profit && <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>

                      {/* Held */}
                      <td style={{ padding: '10px 16px', color: 'var(--text-muted)', fontSize: 11 }}>{p.heldStr}</td>
                    </tr>
                  ))}
                </tbody>

                {/* Totals footer */}
                <tfoot>
                  <tr style={{ borderTop: '1px solid var(--border-active)' }}>
                    <td colSpan={4} style={{ padding: '8px 16px', color: 'var(--text-muted)', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Total</td>
                    <td style={{ padding: '8px 16px', color: 'var(--text-secondary)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>${totalCost.toFixed(2)}</td>
                    <td style={{ padding: '8px 16px', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                      <span style={{ color: totalColor }}>${totalValue.toFixed(2)}</span>
                    </td>
                    <td style={{ padding: '8px 16px', whiteSpace: 'nowrap' }}>
                      <div style={{ color: totalColor, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {totalPnlPos >= 0 ? '+' : ''}${totalPnlPos.toFixed(2)}
                      </div>
                      <div style={{ color: totalColor, fontSize: 10, fontVariantNumeric: 'tabular-nums', marginTop: 1 }}>
                        {totalPnlPct >= 0 ? '+' : ''}{totalPnlPct.toFixed(2)}%
                      </div>
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
            )}
          </div>
        )
      })()}
    </div>
  )
}
