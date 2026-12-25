import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import ComponentsPage from './components/ComponentsPage.jsx'
import HomePage from './pages/HomePage.jsx'
import ComponentDetailPage from './pages/ComponentDetailPage.jsx'
import BuilderPage from './pages/BuilderPage.jsx'
import BudgetPage from './pages/BudgetPage.jsx'
import GamesPage from './pages/GamesPage.jsx'
import GameDetailPage from './pages/GameDetailPage.jsx'
import SampleBuildsPage from './pages/SampleBuildsPage.jsx'
import CheckoutPage from './pages/CheckoutPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import EntryBoundary from './features/intro/EntryBoundary.jsx'
import GamesGate from './components/GamesGate.jsx'
import SiteLayout from './layouts/SiteLayout.jsx'
import { useCatalog } from './context/CatalogContext.jsx'
import { useBuild } from './context/BuildContext.jsx'
import { useCart } from './context/CartContext.jsx'
import { useAuth } from './context/AuthContext.jsx'
import './App.css'

const AccountPage = lazy(() => import('./pages/AccountPage.jsx'))
const AccountAccessPage = lazy(() => import('./pages/AccountAccessPage.jsx'))

function AccountRoute() {
  const { user, status } = useAuth()

  if (status === 'loading') {
    return <main className="catalog-state" role="status">Checking your FORGE session…</main>
  }
  if (!user) {
    return (
      <Suspense fallback={<main className="catalog-state" role="status">Loading sign-in...</main>}>
        <AccountAccessPage />
      </Suspense>
    )
  }
  return (
    <Suspense fallback={<main className="catalog-state" role="status">Loading account...</main>}>
      <AccountPage />
    </Suspense>
  )
}

export default function App() {
  const { status, error, retry } = useCatalog()
  const { hydrated: buildHydrated } = useBuild()
  const { hydrated: cartHydrated } = useCart()

  if (status === 'loading' || (status === 'ready' && (!buildHydrated || !cartHydrated))) {
    return <main className="catalog-state" role="status">Loading FORGE catalog...</main>
  }

  if (status === 'error') {
    return (
      <main className="catalog-state" role="alert">
        <p>{error}</p>
        <button type="button" className="btn btn--secondary" onClick={retry}>Retry</button>
      </main>
    )
  }

  return (
    <>
      <Routes>
        <Route path="/account" element={<AccountRoute />} />
        <Route
          path="/login"
          element={(
            <Suspense fallback={<main className="catalog-state" role="status">Loading sign-in...</main>}>
              <AccountAccessPage />
            </Suspense>
          )}
        />
        <Route element={<EntryBoundary />}>
          <Route element={<SiteLayout />}>
            <Route index element={<HomePage />} />
            <Route path="products" element={<ComponentsPage />} />
            <Route path="products/category/:categorySlug" element={<ComponentsPage />} />
            <Route path="products/part/:partId" element={<ComponentDetailPage />} />
            <Route path="builder" element={<BuilderPage />} />
            <Route path="budget" element={<BudgetPage />} />
            <Route path="games" element={<GamesGate><GamesPage /></GamesGate>} />
            <Route path="games/:profileId" element={<GamesGate><GameDetailPage /></GamesGate>} />
            <Route path="builds" element={<SampleBuildsPage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="cart" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </>
  )
}
