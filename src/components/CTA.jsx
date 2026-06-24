import { useState } from 'react'
import { useInView } from '../hooks/useInView'

export default function CTA() {
  const [ref, inView] = useInView()
  const [submitted, setSubmitted] = useState(false)

  function handleSubmit(e) {
    e.preventDefault()
    setSubmitted(true)
  }

  return (
    <section className="cta-section" id="access">
      <div className="content-wrap">
        <p className="section-tag">Access</p>
        <div
          ref={ref}
          className={`reveal${inView ? ' in-view' : ''}`}
        >
          <h2 className="cta-heading">
            FIND<br />THE MOMENT.
          </h2>
          <p className="cta-sub">
            KAIRO is in private testing. Qualified practitioners may request
            early access. We review applications individually.
          </p>

          {submitted ? (
            <p style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontWeight: 300,
              fontSize: '14px',
              letterSpacing: '0.08em',
              color: 'var(--signal)',
            }}>
              Request received. We'll be in touch.
            </p>
          ) : (
            <form className="cta-form" onSubmit={handleSubmit}>
              <input
                type="email"
                required
                className="cta-input"
                placeholder="your@email.com"
                aria-label="Email address"
              />
              <button type="submit" className="cta-btn">
                Request Access
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  )
}
