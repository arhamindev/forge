import { Outlet } from 'react-router-dom'
import ScrollManager from '../components/ScrollManager.jsx'
import SiteHeader from '../components/SiteHeader.jsx'
import Footer from '../components/Footer.jsx'
import CartDrawer from '../components/CartDrawer.jsx'
import AIAgentWidget from '../components/AIAgentWidget.jsx'
import MobileTabBar from '../components/MobileTabBar.jsx'
import { useIntroEntryReveal } from '../features/intro/EntryBoundary.jsx'

export default function SiteLayout() {
  const { isRevealing } = useIntroEntryReveal()

  return (
    <div className={`site-shell${isRevealing ? ' is-intro-revealing' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <ScrollManager />
      <SiteHeader />
      <main id="main-content" className="site-main" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
      <MobileTabBar />
      <CartDrawer />
      <AIAgentWidget />
    </div>
  )
}
