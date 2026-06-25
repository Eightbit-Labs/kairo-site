import { useState, useEffect, useRef } from 'react'
import { Search, LineChart } from 'lucide-react'

const INTERVALS = [
  { label: '1m',  value: '1' },
  { label: '5m',  value: '5' },
  { label: '15m', value: '15' },
  { label: '1H',  value: '60' },
  { label: '4H',  value: '240' },
  { label: '1D',  value: 'D' },
  { label: '1W',  value: 'W' },
  { label: '1M',  value: 'M' },
]

// Load TradingView script once globally
let tvReady = false
const tvQueue = []

function ensureTVScript(cb) {
  if (tvReady) { cb(); return }
  tvQueue.push(cb)
  if (tvQueue.length > 1) return
  const s = document.createElement('script')
  s.src = 'https://s3.tradingview.com/tv.js'
  s.async = true
  s.onload = () => {
    tvReady = true
    tvQueue.forEach(fn => fn())
    tvQueue.length = 0
  }
  document.head.appendChild(s)
}

let _widgetCounter = 0

export default function Charts({ defaultSymbol }) {
  const [symbol, setSymbol] = useState(defaultSymbol || 'AAPL')
  const [inputVal, setInputVal] = useState(defaultSymbol || 'AAPL')

  useEffect(() => {
    if (defaultSymbol) {
      const sym = defaultSymbol.toUpperCase()
      setSymbol(sym)
      setInputVal(sym)
    }
  }, [defaultSymbol])
  const [interval, setInterval] = useState('D')
  const containerRef = useRef(null)
  const containerIdRef = useRef(`tv_chart_${++_widgetCounter}`)

  useEffect(() => {
    const id = containerIdRef.current
    const el = containerRef.current
    if (!el) return

    el.innerHTML = ''
    el.id = id

    ensureTVScript(() => {
      if (!window.TradingView || !containerRef.current) return
      containerRef.current.innerHTML = ''
      containerRef.current.id = id

      new window.TradingView.widget({
        autosize: true,
        symbol,
        interval,
        timezone: 'America/Chicago',
        theme: 'dark',
        style: '1',
        locale: 'en',
        toolbar_bg: '#1e222d',
        hide_top_toolbar: false,
        hide_legend: false,
        save_image: false,
        enable_publishing: false,
        allow_symbol_change: true,
        container_id: id,
        overrides: {
          'paneProperties.background': '#131722',
          'paneProperties.backgroundType': 'solid',
          'scalesProperties.textColor': '#787b86',
          'paneProperties.vertGridProperties.color': 'rgba(255,255,255,0.04)',
          'paneProperties.horzGridProperties.color': 'rgba(255,255,255,0.04)',
          'symbolWatermarkProperties.transparency': 90,
          'mainSeriesProperties.candleStyle.upColor': '#26a69a',
          'mainSeriesProperties.candleStyle.downColor': '#ef5350',
          'mainSeriesProperties.candleStyle.wickUpColor': '#26a69a',
          'mainSeriesProperties.candleStyle.wickDownColor': '#ef5350',
          'mainSeriesProperties.candleStyle.borderUpColor': '#26a69a',
          'mainSeriesProperties.candleStyle.borderDownColor': '#ef5350',
        },
      })
    })

    return () => {
      if (containerRef.current) containerRef.current.innerHTML = ''
    }
  }, [symbol, interval])

  const handleSearch = () => {
    const sym = inputVal.trim().toUpperCase().replace(/[^A-Z0-9.:/-]/g, '')
    if (sym) setSymbol(sym)
  }

  return (
    <div style={{
      padding: '20px 24px',
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
      height: '100%',
      boxSizing: 'border-box',
    }}>
      <div>
        <div className="section-label">Charts</div>
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: '4px 0 0', color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
          Price Charts
        </h1>
      </div>

      {/* Controls bar */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {/* Symbol search */}
        <div style={{ display: 'flex' }}>
          <input
            value={inputVal}
            onChange={e => setInputVal(e.target.value.toUpperCase())}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="Symbol — e.g. AAPL"
            maxLength={15}
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border)',
              borderRight: 'none',
              borderRadius: '4px 0 0 4px',
              color: 'var(--text-primary)',
              padding: '6px 12px',
              fontSize: 13,
              fontFamily: 'ui-monospace, monospace',
              fontWeight: 600,
              outline: 'none',
              width: 160,
              letterSpacing: '0.04em',
            }}
            onFocus={e => { e.currentTarget.style.borderColor = 'var(--border-active)' }}
            onBlur={e => { e.currentTarget.style.borderColor = 'var(--border)' }}
          />
          <button
            onClick={handleSearch}
            title="Load chart"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              padding: '6px 12px',
              background: 'var(--accent-dim)',
              color: 'var(--accent)',
              border: '1px solid rgba(0,229,160,0.25)',
              borderRadius: '0 4px 4px 0',
              cursor: 'pointer',
              transition: 'opacity 0.1s',
            }}
          >
            <Search size={13} />
          </button>
        </div>

        {/* Interval selector */}
        <div style={{ display: 'flex', gap: 2, background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 4, padding: 2 }}>
          {INTERVALS.map(iv => (
            <button
              key={iv.value}
              onClick={() => setInterval(iv.value)}
              style={{
                padding: '4px 8px',
                background: interval === iv.value ? 'var(--accent-dim)' : 'transparent',
                color: interval === iv.value ? 'var(--accent)' : 'var(--text-muted)',
                border: `1px solid ${interval === iv.value ? 'rgba(0,229,160,0.2)' : 'transparent'}`,
                borderRadius: 3,
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.1s',
                minWidth: 28,
              }}
            >
              {iv.label}
            </button>
          ))}
        </div>

        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <LineChart size={12} style={{ color: 'var(--text-muted)' }} />
          <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Powered by TradingView
          </span>
        </div>
      </div>

      {/* Chart container */}
      <div
        ref={containerRef}
        style={{
          flex: 1,
          minHeight: 420,
          borderRadius: 4,
          overflow: 'hidden',
          border: '1px solid var(--border)',
        }}
      />
    </div>
  )
}
