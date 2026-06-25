import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { ShieldAlert, AlertTriangle, Info, XCircle, Play, Pause, Zap } from 'lucide-react'
import { RadialBarChart, RadialBar, ResponsiveContainer, PolarAngleAxis } from 'recharts'

function GaugeMeter({ value, max, label, color, warningThreshold }) {
  const pct = Math.min(100, (value / max) * 100)
  const isWarning = pct >= warningThreshold
  const gaugeColor = isWarning ? 'var(--warning)' : color
  const data = [{ value: pct }]

  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ position: 'relative', width: 110, height: 72, margin: '0 auto' }}>
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart cx="50%" cy="80%" innerRadius="70%" outerRadius="100%" startAngle={180} endAngle={0} data={data}>
            <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
            <RadialBar background={{ fill: 'rgba(255,255,255,0.05)' }} dataKey="value" fill={gaugeColor} cornerRadius={3} />
          </RadialBarChart>
        </ResponsiveContainer>
        <div style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)', textAlign: 'center' }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: gaugeColor, fontVariantNumeric: 'tabular-nums' }}>{pct.toFixed(0)}%</div>
        </div>
      </div>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 5, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
    </div>
  )
}

function EventRow({ event }) {
  const icons = { critical: XCircle, warning: AlertTriangle, info: Info }
  const Icon = icons[event.severity] || Info
  const colors = { critical: 'var(--bearish)', warning: 'var(--warning)', info: 'var(--accent)' }
  const color = colors[event.severity] || 'var(--text-secondary)'

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
      <Icon size={12} color={color} style={{ marginTop: 2, flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{event.message}</div>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2, fontFamily: 'ui-monospace, monospace' }}>
          {event.symbol && <span style={{ color: 'var(--accent)', marginRight: 8 }}>{event.symbol}</span>}
          {new Date(event.created_at.includes('T') ? event.created_at : event.created_at.replace(' ', 'T') + 'Z').toLocaleString()}
        </div>
      </div>
      <span className={`badge badge-${event.severity}`}>{event.severity}</span>
    </div>
  )
}

export default function RiskMonitor({ agentStatus, onControl }) {
  const [riskEvents, setRiskEvents] = useState([])
  const [portfolio, setPortfolio] = useState(null)
  const [controlling, setControlling] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.getRiskEvents(30),
      api.getPortfolioHistory(1)
    ]).then(([re, ph]) => {
      setRiskEvents(re.events)
      setPortfolio(ph.history[0] || null)
    }).catch(console.error).finally(() => setLoading(false))
  }, [])

  const startingCash = 10000
  const totalValue = portfolio ? Number(portfolio.total_value) : startingCash
  const cashBalance = portfolio ? Number(portfolio.cash_balance) : startingCash
  const investedValue = portfolio ? Number(portfolio.invested_value) : 0
  const drawdown = Math.max(0, (startingCash - totalValue) / startingCash)
  const exposure = totalValue > 0 ? investedValue / totalValue : 0

  const handleControl = async (action) => {
    setControlling(true)
    try {
      await api.controlAgent(action)
      onControl?.()
    } catch (err) {
      alert(err.message)
    } finally {
      setControlling(false)
    }
  }

  const agentRunning = agentStatus?.status === 'running'

  const btnBase = {
    display: 'flex', alignItems: 'center', gap: 5,
    padding: '6px 12px', borderRadius: 4,
    fontSize: 11, fontWeight: 600, cursor: 'pointer'
  }

  return (
    <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div className="section-label">Risk Monitor</div>
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: '4px 0 0', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>Risk & Control</h1>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {/* Gauges */}
        <div className="card" style={{ padding: '16px 24px', display: 'flex', gap: 28, alignItems: 'center', flexWrap: 'wrap' }}>
          <GaugeMeter value={drawdown * 100} max={10} label="Daily Drawdown" color="var(--bullish)" warningThreshold={70} />
          <GaugeMeter value={exposure * 100} max={100} label="Market Exposure" color="var(--accent)" warningThreshold={80} />
          <GaugeMeter value={portfolio?.position_count || 0} max={5} label="Open Positions" color="var(--warning)" warningThreshold={80} />
        </div>

        {/* Agent control */}
        <div className="card" style={{ padding: 16, minWidth: 200 }}>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Agent Control</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              onClick={() => handleControl(agentRunning ? 'pause' : 'resume')}
              disabled={controlling || !agentStatus}
              style={{
                ...btnBase,
                background: agentRunning ? 'var(--warning-dim)' : 'rgba(38,166,154,0.12)',
                color: agentRunning ? 'var(--warning)' : 'var(--bullish)',
                border: `1px solid ${agentRunning ? 'rgba(245,158,11,0.25)' : 'rgba(38,166,154,0.25)'}`
              }}
            >
              {agentRunning ? <><Pause size={11} /> Pause</> : <><Play size={11} /> Resume</>}
            </button>
            <button
              onClick={() => handleControl('force_cycle')}
              disabled={controlling || !agentStatus}
              style={{
                ...btnBase,
                background: 'var(--accent-dim)', color: 'var(--accent)',
                border: '1px solid rgba(0,229,160,0.2)'
              }}
            >
              <Zap size={11} /> Force Cycle
            </button>
          </div>
          {agentStatus && (
            <div style={{ marginTop: 12, fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, fontFamily: 'ui-monospace, monospace' }}>
              <div>Cycles run: <span style={{ color: 'var(--text-secondary)' }}>{agentStatus.cycleCount || 0}</span></div>
              {agentStatus.nextCycleAt && (
                <div>Next cycle: <span style={{ color: 'var(--text-secondary)' }}>{new Date(agentStatus.nextCycleAt).toLocaleTimeString()}</span></div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Portfolio exposure detail */}
      <div className="card" style={{ padding: 16 }}>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Exposure Breakdown</div>
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
          {[
            { label: 'Total Value', value: `$${totalValue.toFixed(2)}`, color: 'var(--text-primary)' },
            { label: 'Cash', value: `$${cashBalance.toFixed(2)}`, color: 'var(--bullish)' },
            { label: 'Invested', value: `$${investedValue.toFixed(2)}`, color: 'var(--accent)' },
            { label: 'Drawdown', value: `${(drawdown * 100).toFixed(2)}%`, color: drawdown > 0.05 ? 'var(--bearish)' : 'var(--bullish)' }
          ].map(m => (
            <div key={m.label} style={{ minWidth: 90 }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>{m.label}</div>
              <div style={{ fontSize: 17, fontWeight: 700, color: m.color, fontVariantNumeric: 'tabular-nums' }}>{m.value}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 14, height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ height: '100%', borderRadius: 2, background: 'var(--accent)', width: `${exposure * 100}%`, transition: 'width 0.5s' }} />
        </div>
        <div style={{ marginTop: 5, display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)' }}>
          <span>Cash</span>
          <span>Invested ({(exposure * 100).toFixed(0)}%)</span>
        </div>
      </div>

      {/* Risk event log */}
      <div className="card" style={{ padding: 16 }}>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          <ShieldAlert size={11} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          Risk Event Log
        </div>
        {loading ? (
          <div style={{ color: 'var(--text-muted)', padding: '10px 0', fontSize: 12 }}>Loading...</div>
        ) : riskEvents.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', padding: '16px 0', textAlign: 'center', fontSize: 12 }}>No risk events recorded yet.</div>
        ) : (
          <div className="scrollbar-thin" style={{ maxHeight: 300, overflowY: 'auto' }}>
            {riskEvents.map(e => <EventRow key={e.id} event={e} />)}
          </div>
        )}
      </div>
    </div>
  )
}
