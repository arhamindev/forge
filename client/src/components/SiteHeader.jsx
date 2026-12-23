import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUpRight, ShoppingCart, UserRound } from 'lucide-react'
import forgeLogo from '../assets/images/forge-logo.webp'
import { useCart } from '../context/CartContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'

const menuLinks = [
  { label: 'Components', to: '/products' },
  { label: 'PC Builder', to: '/builder' },
  { label: 'Budget finder', to: '/budget' },
  { label: 'Sample builds', to: '/builds' },
]

export default function SiteHeader() {
  const [isOpen, setIsOpen] = useState(false)
  const orbRef = useRef(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { itemCount, isDrawerOpen, openDrawer } = useCart()
  const { user, accountOpen, openAccount, openAuth } = useAuth()
  const closeMenu = () => {
    const menuEl = document.getElementById('site-menu')
    if (menuEl?.contains(document.activeElement)) orbRef.current?.focus()
    setIsOpen(false)
  }

  useEffect(() => {
    if (!isOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        orbRef.current?.focus()
        setIsOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  function handleCartOpen() {
    closeMenu()
    openDrawer()
  }

  function handleAccountOpen() {
    closeMenu()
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
    <>
      <header className="site-header">
        <Link className="site-brand" to="/" aria-label="FORGE home" onClick={closeMenu}>
          <span className="site-brand__mark" aria-hidden="true"><img src={forgeLogo} alt="" /></span>
          <span className="site-brand__wordmark">FORGE<span className="site-brand__dot">.</span></span>
        </Link>

        <button
          className={`site-account-trigger${accountOpen ? ' is-active' : ''}${user ? ' is-signed-in' : ''}`}
          type="button"
          onClick={handleAccountOpen}
          aria-label={user ? `Account: signed in as ${user.fullName}. Manage account` : 'Account: log in or sign up'}
          aria-haspopup={import.meta.env.DEV ? undefined : 'dialog'}
          aria-expanded={import.meta.env.DEV ? Boolean(user) && pathname === '/account' : accountOpen}
          aria-controls={import.meta.env.DEV ? undefined : 'account-dialog'}
          title={user ? `Account: ${user.fullName}` : 'Account: log in or sign up'}
        >
          <UserRound size={17} aria-hidden="true" />
          <span className="site-account-trigger__label">Account</span>
          {user && <span className="site-account-trigger__dot" aria-hidden="true" />}
        </button>
        <button
          className={`site-cart-trigger${isDrawerOpen ? ' is-active' : ''}`}
          type="button"
          onClick={handleCartOpen}
          aria-label={itemCount > 0 ? `Open cart, ${itemCount} ${itemCount === 1 ? 'item' : 'items'}` : 'Open cart, empty'}
          aria-haspopup="dialog"
          aria-expanded={isDrawerOpen}
          aria-controls="cart-drawer"
        >
          <ShoppingCart size={17} aria-hidden="true" />
          <span className="site-cart-trigger__label">Cart</span>
          {itemCount > 0 && (
            <span className="site-cart-trigger__count" aria-hidden="true">{itemCount > 99 ? '99+' : itemCount}</span>
          )}
        </button>
        <button
          className={`menu-orb${isOpen ? ' menu-orb--open' : ''}`}
          type="button"
          ref={orbRef}
          aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={isOpen}
          aria-controls="site-menu"
          onClick={() => setIsOpen((open) => !open)}
        >
          <img className="menu-orb__logo" src={forgeLogo} alt="" />
        </button>
        <div className={`iris-menu${isOpen ? ' iris-menu--open' : ''}`} aria-hidden={!isOpen} id="site-menu">
          <nav className="iris-menu__content" aria-label="Main navigation">
            <div className="iris-menu__topline">
              <span className="iris-menu__eyebrow">Explore FORGE</span>
            </div>
            <ul className="iris-menu__links">
              {menuLinks.map((link, index) => (
                <li key={link.label} style={{ '--link-index': index }}>
                  <Link to={link.to} onClick={closeMenu} tabIndex={isOpen ? 0 : -1}>
                    <span className="iris-menu__number">0{index + 1}</span>
                    <span>{link.label}</span>
                    <span className="iris-menu__arrow" aria-hidden="true"><ArrowUpRight size={22} /></span>
                  </Link>
                </li>
              ))}
            </ul>
            <span className="iris-menu__footer">Build with clarity. Compatibility-aware PC planning.</span>
          </nav>
        </div>
      </header>
    </>
  )
}
