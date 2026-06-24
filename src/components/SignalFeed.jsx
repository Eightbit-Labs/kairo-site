import { useEffect, useState } from 'react'
import { useInView } from '../hooks/useInView'

const ENTRIES = [
  { time: '14:32:07', side: 'LONG',  ticker: 'TSLA', price: '$287.40', pnl: null,     signal: 'RSI CROSSOVER · 3TF ALIGNED' },
  { time: '14:32:55', side: 'EXIT',  ticker: 'AAPL', price: '$191.22', pnl: '+2.84%', signal: 'MOMENTUM FADE' },
  { time: '14:33:18', side: 'LONG',  ticker: 'NVDA', price: '$892.15', pnl: null,     signal: 'VOL BREAKOUT · INST FLOW' },
  { time: '14:34:02', side: 'EXIT',  ticker: 'TSLA', price: '$291.87', pnl: '+1.55%', signal: 'TARGET REACHED' },
  { time: '14:34:28', side: 'SHORT', ticker: 'MSFT', price: '$418.30', pnl: null,     signal: 'BEARISH DIVERGENCE · RSI OB' },
  { time: '14:35:11', side: 'EXIT',  ticker: 'NVDA', price: '$905.22', pnl: '+1.46%', signal: 'MOMENTUM CONFIRMED' },
  { time: '14:35:47', side: 'LONG',  ticker: 'META', price: '$512.80', pnl: null,     signal: 'SIGNAL CONFIRMED · SECTOR ROTATION' },
  { time: '14:36:29', side: 'EXIT',  ticker: 'META', price: '$520.40', pnl: '+1.48%', signal: 'TARGET REACHED' },
]

function sideClass(side) {
  if (side === 'LONG')  return 'long'
  if (side === 'SHORT') return 'short'
  return 'exit'
}

export default function SignalFeed() {
  const [ref, inView] = useInView(0.1)
  const [visible, setVisible] = useState(0)

  useEffect(() => {
    if (!inView) return
    if (visible >= ENTRIES.length) return

    const timer = setTimeout(() => {
      setVisible(v => v + 1)
    }, visible === 0 ? 400 : 620)

    return () => clearTimeout(timer)
  }, [inView, visible])

  return (
    <section className="feed section" id="signals">
      <div className="content-wrap">
        <div className="feed-live">
          <span className="feed-live-dot" />
          <span className="feed-live-label">Live Signal Stream</span>
        </div>

        <div ref={ref}>
          <div className="feed-head">
            <span className="feed-head-cell">Time</span>
            <span className="feed-head-cell">Side</span>
            <span className="feed-head-cell">Ticker</span>
            <span className="feed-head-cell">Price</span>
            <span className="feed-head-cell">P&amp;L</span>
            <span className="feed-head-cell">Signal</span>
          </div>

          {ENTRIES.slice(0, visible).map((entry, i) => (
            <div key={i} className="feed-row visible">
              <span className="feed-time">{entry.time}</span>
              <span className={`feed-side ${sideClass(entry.side)}`}>{entry.side}</span>
              <span className="feed-ticker">{entry.ticker}</span>
              <span className="feed-price">{entry.price}</span>
              <span className={`feed-pnl${entry.pnl ? '' : ' empty'}`}>
                {entry.pnl ?? '—'}
              </span>
              <span className="feed-signal-text">{entry.signal}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
