export default function PriceChart() {
  const PRE_BREAK = "M 0 220 L 100 214 L 200 208 L 300 202 L 400 196 L 500 188 L 600 180 L 700 170 L 800 160"
  const FULL_PATH = PRE_BREAK + " L 850 142 L 910 112 L 960 84 L 1020 66 L 1100 54 L 1200 46"
  const BREAKOUT  = "M 800 160 L 850 142 L 910 112 L 960 84 L 1020 66 L 1100 54 L 1200 46"

  return (
    <div className="price-chart-wrap">
      <svg
        className="price-chart"
        viewBox="0 0 1200 260"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          {/* Clip that reveals the full path left-to-right */}
          <clipPath id="chart-reveal">
            <rect x="0" y="0" height="260" width="0">
              <animate
                attributeName="width"
                from="0" to="1200"
                dur="4s"
                calcMode="spline"
                keyTimes="0;1"
                keySplines="0.16 1 0.3 1"
                fill="freeze"
                begin="0.4s"
              />
            </rect>
          </clipPath>

          {/* Clip that reveals the breakout segment, starting later */}
          <clipPath id="breakout-reveal">
            <rect x="800" y="0" height="260" width="0">
              <animate
                attributeName="width"
                from="0" to="400"
                dur="1.8s"
                calcMode="spline"
                keyTimes="0;1"
                keySplines="0.16 1 0.3 1"
                fill="freeze"
                begin="3.2s"
              />
            </rect>
          </clipPath>

          <filter id="signal-glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Subtle grid lines */}
        <line x1="0" y1="70"  x2="1200" y2="70"  stroke="#1A1F33" strokeWidth="1" />
        <line x1="0" y1="140" x2="1200" y2="140" stroke="#1A1F33" strokeWidth="1" />
        <line x1="0" y1="210" x2="1200" y2="210" stroke="#1A1F33" strokeWidth="1" />

        {/* Main price path — silver, draws from left */}
        <path
          d={FULL_PATH}
          fill="none"
          stroke="#8A94A8"
          strokeWidth="1.5"
          opacity="0.4"
          clipPath="url(#chart-reveal)"
        />

        {/* Breakout overlay — signal green, starts drawing at the kairos moment */}
        <path
          d={BREAKOUT}
          fill="none"
          stroke="#00E5A0"
          strokeWidth="1.5"
          opacity="0.7"
          clipPath="url(#breakout-reveal)"
        />

        {/* Kairos signal marker — the I motif applied to the chart */}
        <g opacity="0">
          <animate attributeName="opacity" from="0" to="1" dur="0.5s" begin="3.1s" fill="freeze" />

          {/* Vertical I-bar (price candle metaphor — same as the logo) */}
          <line
            x1="800" y1="28"
            x2="800" y2="252"
            stroke="#00E5A0"
            strokeWidth="1"
            opacity="0.4"
          />

          {/* Signal dot */}
          <circle cx="800" cy="160" r="4.5" fill="#00E5A0" />

          {/* Expanding pulse ring */}
          <circle cx="800" cy="160" r="4.5" fill="none" stroke="#00E5A0" strokeWidth="1" opacity="0.9">
            <animate attributeName="r"       from="4.5" to="32" dur="2.2s" begin="3.4s" repeatCount="indefinite" />
            <animate attributeName="opacity" from="0.9" to="0"  dur="2.2s" begin="3.4s" repeatCount="indefinite" />
          </circle>

          {/* Second offset pulse for layered effect */}
          <circle cx="800" cy="160" r="4.5" fill="none" stroke="#00E5A0" strokeWidth="0.5" opacity="0.5">
            <animate attributeName="r"       from="4.5" to="22" dur="2.2s" begin="4s" repeatCount="indefinite" />
            <animate attributeName="opacity" from="0.5" to="0"  dur="2.2s" begin="4s" repeatCount="indefinite" />
          </circle>
        </g>

        {/* Signal label at breakout point */}
        <g opacity="0">
          <animate attributeName="opacity" from="0" to="1" dur="0.5s" begin="3.4s" fill="freeze" />
          <text
            x="815" y="154"
            fontFamily="'Barlow Condensed', sans-serif"
            fontWeight="700"
            fontSize="9"
            letterSpacing="2"
            fill="#00E5A0"
            opacity="0.7"
          >
            KAIROS
          </text>
        </g>
      </svg>
    </div>
  )
}
