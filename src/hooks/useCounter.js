import { useEffect, useState } from 'react'

export function useCounter(target, duration = 1400, isActive = false) {
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (!isActive) return
    const start = performance.now()
    let raf

    function tick(now) {
      const t = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(Math.round(eased * target))
      if (t < 1) raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, isActive])

  return value
}
