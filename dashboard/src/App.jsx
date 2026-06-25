import { useState, useEffect, useCallback } from 'react'
import { api } from './lib/api'
import { useSocket } from './lib/useSocket'
import TopBar from './components/TopBar'
import Sidebar from './components/Sidebar'
import Overview from './components/Overview'
import SignalFeed from './components/SignalFeed'
import StrategyInspector from './components/StrategyInspector'
import RiskMonitor from './components/RiskMonitor'
import Settings from './components/Settings'
import Charts from './components/Charts'
import WeightTracker from './components/WeightTracker'

export default function App() {
  const [view, setView] = useState('overview')
  const [agentStatus, setAgentStatus] = useState(null)
  const [chartSymbol, setChartSymbol] = useState(null)

  const openChart = (symbol) => {
    setChartSymbol(symbol)
    setView('charts')
  }

  const [livePortfolio, setLivePortfolio] = useState(null)
  const [liveTrade, setLiveTrade] = useState(null)

  const fetchStatus = useCallback(() => {
    api.getAgentStatus().then(setAgentStatus).catch(() => {})
  }, [])

  useEffect(() => {
    fetchStatus()
    const t = setInterval(fetchStatus, 15000)
    return () => clearInterval(t)
  }, [fetchStatus])

  useSocket((msg) => {
    switch (msg.type) {
      case 'portfolio_update':
        setLivePortfolio(msg.data)
        break
      case 'trade':
      case 'stop_loss':
        setLiveTrade(msg.data)
        fetchStatus()
        break
      case 'status':
        setAgentStatus(prev => ({ ...prev, ...msg.data }))
        break
    }
  })

  const views = {
    overview:   <Overview agentStatus={agentStatus} livePortfolio={livePortfolio} liveTrade={liveTrade} onOpenChart={openChart} />,
    signals:    <SignalFeed />,
    strategies: <StrategyInspector />,
    risk:       <RiskMonitor agentStatus={agentStatus} onControl={fetchStatus} />,
    settings:   <Settings agentStatus={agentStatus} />,
    charts:     <Charts defaultSymbol={chartSymbol} />,
    weights:    <WeightTracker />
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--bg-primary)' }}>
      <TopBar agentStatus={agentStatus} onOpenChart={openChart} />
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <Sidebar active={view} setActive={setView} />
        <main style={{ flex: 1, overflowY: 'auto' }} className="scrollbar-thin">
          {views[view]}
        </main>
      </div>
    </div>
  )
}
