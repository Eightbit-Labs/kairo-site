import { useRef, useState } from 'react'
import Wordmark from './Wordmark'
import PriceChart from './PriceChart'

export default function Hero() {
  const heroRef = useRef(null)
  const [cross, setCross] = useState({ x: -9999, y: -9999 })
  const [crossVisible, setCrossVisible] = useState(false)

  function onMouseMove(e) {
    const rect = heroRef.current.getBoundingClientRect()
    setCross({ x: e.clientX - rect.left, y: e.clientY - rect.top })
    if (!crossVisible) setCrossVisible(true)
  }

  function onMouseLeave() {
    setCrossVisible(false)
  }

  return (
    <section
      ref={heroRef}
      className="hero"
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
    >
      {/* Periodic scanline sweep — ambient atmosphere */}
      <div className="hero-scan-wrap" aria-hidden="true">
        <div className="hero-scan-line" />
      </div>

      <PriceChart />

      {/* Trading chart crosshair — follows cursor */}
      <div
        className="hero-crosshair"
        aria-hidden="true"
        style={{ opacity: crossVisible ? 1 : 0 }}
      >
        <div className="hero-cross-h" style={{ top: cross.y }} />
        <div className="hero-cross-v" style={{ left: cross.x }} />
        <div className="hero-cross-dot" style={{ top: cross.y, left: cross.x }} />
      </div>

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
