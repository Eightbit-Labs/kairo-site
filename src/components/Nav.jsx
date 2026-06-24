import Wordmark from './Wordmark'

export default function Nav() {
  return (
    <nav className="nav">
      <Wordmark size="nav" isStatic />
      <div className="nav-links">
        <a href="#system" className="nav-link">System</a>
        <a href="#signals" className="nav-link">Signals</a>
        <a href="#access" className="nav-link nav-link--cta">Request Access</a>
      </div>
    </nav>
  )
}
