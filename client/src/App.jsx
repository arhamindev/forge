import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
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
const DevLoginPage = import.meta.env.DEV ? lazy(() => import('./pages/DevLoginPage.jsx')) : null

function loginReturnPath(location) {
  const requestedPath = location.state?.from
  if (
    typeof requestedPath === 'string'
    && requestedPath.startsWith('/')
    && !requestedPath.startsWith('//')
    && requestedPath !== '/login'
  ) {
    return requestedPath
  }
  return '/account'
}

function DevelopmentAuthGate({ children }) {
  const location = useLocation()
  const { user, status, refreshUser } = useAuth()
  const [verifiedPath, setVerifiedPath] = useState('')
  const pendingVerification = useRef({ path: '', request: null })

  useEffect(() => {
    if (!import.meta.env.DEV) return undefined

    const path = location.pathname
    let active = true
    if (pendingVerification.current.path !== path) {
      pendingVerification.current = { path, request: refreshUser() }
    }
    pendingVerification.current.request.then(() => {
      if (active) setVerifiedPath(path)
    })
    return () => {
      active = false
    }
  }, [location.pathname, refreshUser])

  if (!import.meta.env.DEV) return children
  if (status === 'loading' || verifiedPath !== location.pathname) {
    return <main className="catalog-state" role="status">Checking development session...</main>
  }
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }
  return children
}

function DevelopmentLogoutPage() {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const logoutRequest = useRef(null)

  useEffect(() => {
    if (!logoutRequest.current) logoutRequest.current = logout()
    let active = true
    logoutRequest.current
      .then(() => {
        if (active) navigate('/', { replace: true })
      })
      .catch((error) => {
        if (active) {
          navigate('/account', {
            replace: true,
            state: { logoutError: error?.message || 'Sign out could not be completed. Please try again.' },
          })
        }
      })
    return () => {
      active = false
    }
  }, [logout, navigate])

  return <main className="catalog-state" role="status">Signing out...</main>
}

export default function App() {
  const { status, error, retry } = useCatalog()
  const { hydrated: buildHydrated } = useBuild()
  const { hydrated: cartHydrated } = useCart()
  const location = useLocation()
  const { pathname } = location
  const { user } = useAuth()
  const devMode = import.meta.env.DEV

  if (devMode && pathname === '/login') {
    if (user) return <Navigate to={loginReturnPath(location)} replace />
    return (
      <Suspense fallback={<main className="catalog-state" role="status">Loading sign-in...</main>}>
        <DevLoginPage />
      </Suspense>
    )
  }

  if (devMode && pathname === '/logout') return <DevelopmentLogoutPage />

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
        <Route
          path="/account"
          element={(
            <DevelopmentAuthGate>
              <Suspense fallback={<main className="catalog-state" role="status">Loading account...</main>}>
                <AccountPage />
              </Suspense>
            </DevelopmentAuthGate>
          )}
        />
        {!devMode && <Route path="/login" element={<Navigate to="/" replace />} />}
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
            <Route path="checkout" element={<DevelopmentAuthGate><CheckoutPage /></DevelopmentAuthGate>} />
            <Route path="cart" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </>
  )
}
