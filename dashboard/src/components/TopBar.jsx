import { useState, useEffect } from 'react'
import { Timer } from 'lucide-react'

function KairoMark({ size = 19 }) {
  const seg = {
    fontFamily: "'Barlow Condensed', sans-serif",
    fontWeight: 800,
    fontSize: size,
    letterSpacing: '-0.015em',
    color: 'var(--text-primary)',
    lineHeight: 1,
    textTransform: 'uppercase',
  }
  return (
    <div style={{ display: 'flex', alignItems: 'baseline' }}>
      <span style={seg}>KA</span>
      <span style={{ ...seg, position: 'relative', display: 'inline-block' }}>
        I
        <span style={{
          position: 'absolute',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 1.5,
          top: '-0.28em',
          bottom: '-0.22em',
          background: 'var(--signal)',
          boxShadow: '0 0 6px rgba(0, 229, 160, 0.4)',
          pointerEvents: 'none',
        }} />
      </span>
      <span style={seg}>RO</span>
    </div>
  )
}

function useCountdown(targetIso) {
  const [secondsLeft, setSecondsLeft] = useState(null)
  useEffect(() => {
    if (!targetIso) { setSecondsLeft(null); return }
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(targetIso) - Date.now()) / 1000))
      setSecondsLeft(diff)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [targetIso])
  return secondsLeft
}

export default function TopBar({ agentStatus, onOpenChart }) {
  const isRunning = agentStatus?.status === 'running'
  const isMarketOpen = agentStatus?.marketOpen
  const secondsLeft = useCountdown(agentStatus?.nextCycleAt)

  const fmtCountdown = (s) => {
    if (s === null || s === undefined) return null
    if (s === 0) return 'now'
    const m = Math.floor(s / 60)
    const sec = s % 60
    return m > 0 ? `${m}m ${sec.toString().padStart(2, '0')}s` : `${sec}s`
  }

  return (
    <header style={{
      height: 40,
      background: 'var(--bg-surface)',
      borderBottom: '1px solid var(--border)',
      display: 'flex',
      alignItems: 'center',
      padding: '0 16px',
      gap: 16,
      flexShrink: 0,
      zIndex: 10
    }}>
      {/* Logo */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 4 }}>
        <KairoMark size={19} />
        <span style={{
          fontSize: 9,
          fontFamily: "'Barlow', sans-serif",
          fontWeight: 300,
          letterSpacing: '0.32em',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          marginLeft: 2,
          lineHeight: 1,
        }}>
          Trader
        </span>
      </div>

      <div style={{ width: 1, height: 18, background: 'var(--border)' }} />

      {/* Agent status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <div className="live-dot" style={{ background: isRunning ? 'var(--bullish)' : 'var(--bearish)' }} />
        <span style={{
          fontSize: 11, fontWeight: 600,
          color: isRunning ? 'var(--bullish)' : 'var(--bearish)',
          textTransform: 'uppercase', letterSpacing: '0.06em',
          fontFamily: 'ui-monospace, monospace'
        }}>
          {agentStatus?.status || 'offline'}
        </span>
      </div>

      <div style={{ width: 1, height: 18, background: 'var(--border)' }} />

      {/* Market status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Market</span>
        <span style={{
          fontSize: 11, fontWeight: 600,
          color: isMarketOpen ? 'var(--bullish)' : 'var(--text-muted)',
          fontFamily: 'ui-monospace, monospace'
        }}>
          {isMarketOpen ? 'Open' : 'Closed'}
        </span>
      </div>

      {/* Next cycle countdown */}
      {secondsLeft !== null && (
        <>
          <div style={{ width: 1, height: 18, background: 'var(--border)' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Timer size={11} color="var(--text-muted)" />
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Next</span>
            <span style={{
              fontSize: 11, fontWeight: 700,
              color: secondsLeft === 0 ? 'var(--bullish)' : 'var(--accent)',
              fontFamily: 'ui-monospace, monospace'
            }}>
              {fmtCountdown(secondsLeft)}
            </span>
          </div>
        </>
      )}

      <div style={{ flex: 1 }} />

      {/* Watched symbols */}
      {agentStatus?.symbolsWatched?.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Watching</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {agentStatus.symbolsWatched.map(sym => (
              <button
                key={sym}
                onClick={() => onOpenChart?.(sym)}
                title={`Open ${sym} chart`}
                style={{
                  fontSize: 10, padding: '1px 5px',
                  background: 'var(--accent-dim)', color: 'var(--accent)',
                  borderRadius: 3, fontWeight: 700,
                  fontFamily: 'ui-monospace, monospace',
                  border: 'none', cursor: 'pointer',
                  transition: 'background 0.1s'
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(0,229,160,0.18)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--accent-dim)'}
              >
                {sym}
              </button>
            ))}
          </div>
        </div>
      )}

    </header>
  )
}
