import Nav from './components/Nav'
import Hero from './components/Hero'
import Philosophy from './components/Philosophy'
import HowItWorks from './components/HowItWorks'
import SignalFeed from './components/SignalFeed'
import Specs from './components/Specs'
import CTA from './components/CTA'
import Footer from './components/Footer'

export default function App() {
  return (
    <div className="app">
      <Nav />
      <main>
        <Hero />
        <Philosophy />
        <HowItWorks />
        <SignalFeed />
        <Specs />
        <CTA />
      </main>
      <Footer />
    </div>
  )
}
