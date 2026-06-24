import Wordmark from './Wordmark'
import PriceChart from './PriceChart'

export default function Hero() {
  return (
    <section className="hero">
      <PriceChart />
      <div className="hero-content">
        <p className="hero-eyebrow">Autonomous Trading System &nbsp;·&nbsp; Eightbit Labs</p>
        <Wordmark size="hero" />
        <p className="hero-tagline">The right moment. Automated.</p>
        <a href="#access" className="hero-cta">
          Request Early Access
          <span className="hero-cta-arrow">→</span>
        </a>
      </div>
    </section>
  )
}
