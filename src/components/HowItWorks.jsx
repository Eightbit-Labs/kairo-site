import { useInView } from '../hooks/useInView'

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

export default function HowItWorks() {
  const [ref, inView] = useInView()

  return (
    <section className="how section" id="system">
      <div className="content-wrap">
        <p className="section-tag">System</p>
        <div
          ref={ref}
          className="how-grid"
        >
          {CAPABILITIES.map((cap, i) => (
            <div
              key={cap.index}
              className={`how-card reveal${inView ? ' in-view' : ''} reveal-delay-${i + 1}`}
            >
              <span className="how-index">{cap.index}</span>
              <div className="how-stat">{cap.stat}</div>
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
