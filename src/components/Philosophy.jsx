import { useInView } from '../hooks/useInView'

export default function Philosophy() {
  const [ref, inView] = useInView()

  return (
    <section className="phil section" id="philosophy">
      <div className="content-wrap">
        <p className="section-tag">Name &amp; Purpose</p>
        <div
          ref={ref}
          className={`phil-grid reveal${inView ? ' in-view' : ''}`}
        >
          <div>
            <div className="phil-greek">ΚΑΙΡΟΣ</div>
            <p className="phil-def">
              "Kairos" — Ancient Greek. The critical, fleeting, opportune moment.
              Distinct from <em>chronos</em> (sequential time), kairos is
              qualitative: the exact instant when conditions align for decisive
              action. It cannot be scheduled. Only recognized.
            </p>
          </div>

          <div>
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
