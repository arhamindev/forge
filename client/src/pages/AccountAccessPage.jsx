import { Navigate, Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import AuthPanel from '../components/AuthPanel.jsx'
import AccountLoading from '../components/AccountLoading.jsx'
import './DevLoginPage.css'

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

export default function AccountAccessPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, status, bootError, refreshUser } = useAuth()

  if (status === 'loading') {
    return <AccountLoading message="Checking your FORGE session" />
  }

  if (user) {
    return <Navigate to={loginReturnPath(location)} replace />
  }

  const returnPath = loginReturnPath(location)

  return (
    <main className="dev-login">
      <header className="dev-login__top">
        <Link className="dev-login__brand" to="/" aria-label="FORGE home">FORGE<span>.</span></Link>
        <Link className="dev-login__environment" to="/"><ArrowLeft size={14} /> Back to FORGE</Link>
      </header>
      <div className="dev-login__layout">
        <section className="dev-login__intro">
          <p className="dev-login__eyebrow">YOUR FORGE ACCOUNT</p>
          <h1>Build plans.<br />Kept in reach.</h1>
          <p className="dev-login__description">Sign in to manage your profile and account activity. Browsing components and building a PC remain open to everyone.</p>
          <div className="dev-login__notice">
            <ShieldCheck size={18} />
            <p>Your sign-in is verified by the FORGE account service. Session credentials are handled by a secure HttpOnly cookie.</p>
          </div>
        </section>

        <section className="dev-login__card" aria-label="Account access">
          {status === 'error' && (
            <div className="dev-login__error" role="alert">
              <p>{bootError || 'The account service could not be reached.'}</p>
              <button type="button" onClick={() => refreshUser()}>Try again</button>
            </div>
          )}
          <AuthPanel
            initialView={location.state?.authView === 'forgot' ? 'forgot' : 'login'}
            onSuccess={() => navigate(returnPath, { replace: true })}
          />
        </section>
      </div>
      <footer className="dev-login__footer">FORGE · PC building, account services</footer>
    </main>
  )
}
