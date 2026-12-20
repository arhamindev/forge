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
import './App.css'

export default function App() {
  return (
    <>
      <Routes>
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
