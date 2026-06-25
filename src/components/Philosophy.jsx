import { useInView } from '../hooks/useInView'

const GREEK = [...'ΚΑΙΡΟΣ']

export default function Philosophy() {
  const [ref, inView] = useInView()

  return (
    <section className="phil section" id="philosophy">
      <div className="content-wrap">
        <p className="section-tag">Name &amp; Purpose</p>
        <div
          ref={ref}
          className={`phil-grid${inView ? ' greek-active' : ''}`}
        >
          <div>
            {/* Each character reveals in sequence — the word itself is a kairos moment */}
            <div className="phil-greek">
              {GREEK.map((char, i) => (
                <span
                  key={i}
                  className="greek-char"
                  style={{ transitionDelay: `${0.07 * i}s` }}
                >
                  {char}
                </span>
              ))}
            </div>
            <p className={`phil-def reveal${inView ? ' in-view' : ''}`} style={{ transitionDelay: '0.5s' }}>
              "Kairos" — Ancient Greek. The critical, fleeting, opportune moment.
              Distinct from <em>chronos</em> (sequential time), kairos is
              qualitative: the exact instant when conditions align for decisive
              action. It cannot be scheduled. Only recognized.
            </p>
          </div>

          <div className={`reveal${inView ? ' in-view' : ''}`} style={{ transitionDelay: '0.3s' }}>
            <div className="phil-divider" />
            <p className="phil-copy">
              Trading is not about watching the clock. It is about recognizing
              the one moment when <strong>risk, momentum, and signal converge</strong> —
              then acting before that window closes.
              <br /><br />
              Most systems react. They scan, confirm, deliberate, and execute —
              each step burning milliseconds the market does not wait for.
              <br /><br />
              KAIRO is named for the moment itself. And built to find it
              faster than any human can.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
