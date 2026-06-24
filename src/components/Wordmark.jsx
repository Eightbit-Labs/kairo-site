export default function Wordmark({ size = 'nav', isStatic = false }) {
  return (
    <div className={`wm wm--${size}${isStatic ? ' wm--static' : ''}`}>
      <span className="wm-seg">KA</span>
      <span className="wm-seg wm-i">I</span>
      <span className="wm-seg">RO</span>
    </div>
  )
}
