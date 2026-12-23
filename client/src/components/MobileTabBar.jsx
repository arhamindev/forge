import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Cpu, House, ShoppingCart, UserRound, Wrench } from 'lucide-react'
import { useCart } from '../context/CartContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import './MobileTabBar.css'

export default function MobileTabBar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { itemCount, isDrawerOpen, openDrawer } = useCart()
  const { user, accountOpen, openAccount, openAuth } = useAuth()

  const isHome = pathname === '/'
  const isComponents = pathname.startsWith('/products')
  const isBuilder = pathname.startsWith('/builder')

  function handleAccount() {
    if (import.meta.env.DEV) {
      if (user) {
        navigate('/account')
        return
      }
      navigate('/login', { state: { from: '/account' } })
      return
    }
    if (user) {
      openAccount()
      return
    }
    openAuth('login')
  }

  return (
    <nav className="mobile-tabbar" aria-label="Primary navigation">
      <div className="mobile-tabbar__inner">
        <Link
          className={`mobile-tabbar__item${isHome ? ' is-active' : ''}`}
          to="/"
          aria-current={isHome ? 'page' : undefined}
        >
          <span className="mobile-tabbar__icon"><House size={20} strokeWidth={1.9} aria-hidden="true" /></span>
          <span className="mobile-tabbar__label">Home</span>
        </Link>

        <Link
          className={`mobile-tabbar__item${isComponents ? ' is-active' : ''}`}
          to="/products"
          aria-current={isComponents ? 'page' : undefined}
        >
          <span className="mobile-tabbar__icon"><Cpu size={20} strokeWidth={1.9} aria-hidden="true" /></span>
          <span className="mobile-tabbar__label">Components</span>
        </Link>

        <Link
          className={`mobile-tabbar__item${isBuilder ? ' is-active' : ''}`}
          to="/builder"
          aria-current={isBuilder ? 'page' : undefined}
        >
          <span className="mobile-tabbar__icon"><Wrench size={20} strokeWidth={1.9} aria-hidden="true" /></span>
          <span className="mobile-tabbar__label">Builder</span>
        </Link>

        <button
          type="button"
          className={`mobile-tabbar__item mobile-tabbar__item--button${isDrawerOpen ? ' is-active' : ''}`}
          onClick={openDrawer}
          aria-label={itemCount > 0 ? `Open cart, ${itemCount} ${itemCount === 1 ? 'item' : 'items'}` : 'Open cart, empty'}
          aria-haspopup="dialog"
          aria-expanded={isDrawerOpen}
          aria-controls="cart-drawer"
        >
          <span className="mobile-tabbar__icon">
            <ShoppingCart size={20} strokeWidth={1.9} aria-hidden="true" />
            {itemCount > 0 && (
              <span className="mobile-tabbar__badge" aria-hidden="true">{itemCount > 99 ? '99+' : itemCount}</span>
            )}
          </span>
          <span className="mobile-tabbar__label">Cart</span>
        </button>

        <button
          type="button"
          className={`mobile-tabbar__item mobile-tabbar__item--button${(import.meta.env.DEV ? Boolean(user) && pathname === '/account' : accountOpen) ? ' is-active' : ''}${user ? ' is-signed-in' : ''}`}
          onClick={handleAccount}
          aria-label={user ? `Account: signed in as ${user.fullName}. Manage account` : 'Account: log in or sign up'}
          aria-haspopup={import.meta.env.DEV ? undefined : 'dialog'}
          aria-expanded={import.meta.env.DEV ? Boolean(user) && pathname === '/account' : accountOpen}
          aria-controls={import.meta.env.DEV ? undefined : 'account-dialog'}
        >
          <span className="mobile-tabbar__icon">
            <UserRound size={20} strokeWidth={1.9} aria-hidden="true" />
            {user && <span className="mobile-tabbar__dot" aria-hidden="true" />}
          </span>
          <span className="mobile-tabbar__label">Account</span>
        </button>
      </div>
    </nav>
  )
}
