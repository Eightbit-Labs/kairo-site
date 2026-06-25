import { useInView } from '../hooks/useInView'

const SPECS = [
  { param: 'Execution latency',      value: '48ms' },
  { param: 'Monitored timeframes',   value: '3 simultaneous' },
  { param: 'Indicators',             value: 'RSI · MACD · Volume · Momentum · Price Structure' },
  { param: 'Asset class',            value: 'US Equities' },
  { param: 'Session',                value: 'Regular trading hours — 09:30 to 16:00 EST' },
  { param: 'Position sizing',        value: 'Dynamic · risk-adjusted per trade' },
  { param: 'Backtested period',      value: '2018 – 2026' },
  { param: 'Order types',            value: 'Market · Limit · Stop-loss' },
]

export default function Specs() {
  const [ref, inView] = useInView()

  return (
    <section className="specs section">
      <div className="content-wrap">
        <p className="section-tag">Specification</p>
        <div ref={ref} className="specs-table">
          {SPECS.map(({ param, value }, i) => (
            <div
              key={param}
              className={`specs-row reveal${inView ? ' in-view' : ''}`}
              style={{ transitionDelay: inView ? `${i * 0.065}s` : '0s' }}
            >
              <span className="specs-param">{param}</span>
              <span className="specs-value">{value}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
