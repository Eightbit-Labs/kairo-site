import { useState, useEffect } from 'react'
import { useInView } from '../hooks/useInView'
import { useCounter } from '../hooks/useCounter'

const CAPABILITIES = [
  {
    index: '01',
    name: 'DETECT',
    stat: '3',
    statLabel: 'Timeframes',
    body: 'Momentum, volume, and price structure monitored simultaneously across intraday, daily, and weekly charts. KAIRO identifies the precise configuration that historically precedes a move — before it happens.',
  },
  {
    index: '02',
    name: 'DECIDE',
    stat: '<1ms',
    statLabel: 'Decision',
    body: 'Risk, sizing, and direction resolved in a single evaluation pass. No second-guessing. No committee. If the signal is there, the decision is already made.',
  },
  {
    index: '03',
    name: 'EXECUTE',
    stat: '48ms',
    statLabel: 'Latency',
    body: 'Order placed. Position opened. In 48 milliseconds. The window that would close before you finished reading this sentence stays open for KAIRO.',
  },
]

// Handles both counter (e.g. "48ms", "3") and typewriter (e.g. "<1ms") cases
function AnimatedStat({ raw, inView }) {
  const numMatch = raw.match(/^(\d+)(ms)?$/)
  const isNumeric = !!numMatch
  const target = isNumeric ? parseInt(numMatch[1]) : 0
  const suffix = isNumeric ? (numMatch[2] ?? '') : ''
  const duration = target <= 5 ? 700 : 1500

  // Always called — hooks must be unconditional
  const count = useCounter(target, duration, inView && isNumeric)

  const [typeLen, setTypeLen] = useState(0)
  useEffect(() => {
    if (isNumeric || !inView) return
    if (typeLen >= raw.length) return
    const t = setTimeout(() => setTypeLen(v => v + 1), 130)
    return () => clearTimeout(t)
  }, [inView, typeLen, raw, isNumeric])

  if (!isNumeric) {
    return (
      <>
        {raw.slice(0, typeLen)}
        {typeLen < raw.length && <span className="how-cursor">_</span>}
      </>
    )
  }

  return <>{count}{suffix}</>
}

export default function HowItWorks() {
  const [ref, inView] = useInView()

  return (
    <section className="how section" id="system">
      <div className="content-wrap">
        <p className="section-tag">System</p>
        <div ref={ref} className="how-grid">
          {CAPABILITIES.map((cap, i) => (
            <div
              key={cap.index}
              className={`how-card reveal${inView ? ' in-view' : ''} reveal-delay-${i + 1}`}
            >
              <span className="how-index">{cap.index}</span>
              <div className="how-stat">
                <AnimatedStat raw={cap.stat} inView={inView} />
              </div>
              <span className="how-stat-label">{cap.statLabel}</span>
              <span className="how-name">{cap.name}</span>
              <p className="how-body">{cap.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
