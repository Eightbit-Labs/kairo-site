import { LayoutDashboard, Radio, BarChart2, ShieldAlert, Settings, LineChart, Sliders } from 'lucide-react'

const navItems = [
  { id: 'overview',    label: 'Overview',          icon: LayoutDashboard },
  { id: 'signals',     label: 'Signal Feed',        icon: Radio },
  { id: 'strategies',  label: 'Strategies',         icon: BarChart2 },
  { id: 'risk',        label: 'Risk Monitor',       icon: ShieldAlert },
  { id: 'settings',    label: 'Settings',           icon: Settings },
  { id: 'charts',      label: 'Charts',             icon: LineChart },
  { id: 'weights',     label: 'Weight Evolution',   icon: Sliders },
]

export default function Sidebar({ active, setActive }) {
  return (
    <aside style={{
      width: 56,
      minHeight: '100%',
      background: 'var(--bg-surface)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      padding: '8px 0',
      gap: 2,
      flexShrink: 0
    }}>
      {navItems.map(item => {
        const Icon = item.icon
        const isActive = active === item.id
        return (
          <button
            key={item.id}
            onClick={() => setActive(item.id)}
            title={item.label}
            style={{
              width: 40, height: 40,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              borderRadius: 4,
              border: 'none',
              background: isActive ? 'var(--accent-dim)' : 'transparent',
              color: isActive ? 'var(--accent)' : 'var(--text-muted)',
              cursor: 'pointer',
              transition: 'color 0.1s, background 0.1s',
              position: 'relative',
              flexShrink: 0
            }}
            onMouseEnter={e => {
              if (!isActive) e.currentTarget.style.color = 'var(--text-secondary)'
            }}
            onMouseLeave={e => {
              if (!isActive) e.currentTarget.style.color = 'var(--text-muted)'
            }}
          >
            {isActive && (
              <div style={{
                position: 'absolute',
                left: 0, top: '20%', bottom: '20%',
                width: 2,
                background: 'var(--accent)',
                borderRadius: '0 2px 2px 0'
              }} />
            )}
            <Icon size={16} />
          </button>
        )
      })}
    </aside>
  )
}
