import { handleAgentChat, handleAgentStatus, handleHealth } from '../controllers/agentController.js'
import {
  handleForgotPassword,
  handleLogin,
  handleLogout,
  handleMe,
  handleRegister,
  handleUpdateProfile,
} from '../controllers/authController.js'
import { handleCreateOrder, handleListOrders } from '../controllers/orderController.js'
import {
  handleGetCatalog,
  handleGetProduct,
  handleListCategories,
  handleListCategoryProducts,
  handleListProducts,
} from '../controllers/catalogController.js'
import { handleDevSession, handleDevSessionLogout } from '../controllers/devSessionController.js'

const routes = [
  { method: 'GET', path: '/api/health', handler: handleHealth },
  { method: 'GET', path: '/api/catalog', handler: handleGetCatalog },
  { method: 'GET', path: '/api/catalog/categories', handler: handleListCategories },
  { method: 'GET', path: '/api/catalog/categories/:categorySlug/products', handler: handleListCategoryProducts },
  { method: 'GET', path: '/api/catalog/products', handler: handleListProducts },
  { method: 'GET', path: '/api/catalog/products/:productId', handler: handleGetProduct },
  { method: 'GET', path: '/api/agent/status', handler: handleAgentStatus },
  { method: 'POST', path: '/api/agent/chat', handler: handleAgentChat },
  { method: 'POST', path: '/api/auth/register', handler: handleRegister },
  { method: 'POST', path: '/api/auth/login', handler: handleLogin },
  { method: 'POST', path: '/api/auth/logout', handler: handleLogout },
  { method: 'GET', path: '/api/auth/me', handler: handleMe },
  { method: 'PUT', path: '/api/auth/profile', handler: handleUpdateProfile },
  { method: 'POST', path: '/api/auth/forgot-password', handler: handleForgotPassword },
  { method: 'GET', path: '/api/orders', handler: handleListOrders },
  { method: 'POST', path: '/api/orders', handler: handleCreateOrder },
]

const devRoutes = [
  { method: 'GET', path: '/api/dev/session', handler: handleDevSession },
  { method: 'POST', path: '/api/dev/session', handler: handleDevSession },
  { method: 'POST', path: '/api/dev/session/logout', handler: handleDevSessionLogout },
]

function matchPath(pattern, pathname) {
  const expected = pattern.split('/')
  const actual = pathname.split('/')
  if (expected.length !== actual.length) return null

  const params = {}
  for (let index = 0; index < expected.length; index += 1) {
    const segment = expected[index]
    if (segment.startsWith(':')) {
      try {
        params[segment.slice(1)] = decodeURIComponent(actual[index])
      } catch {
        return null
      }
    } else if (segment !== actual[index]) {
      return null
    }
  }
  return params
}

export function resolveApiRoute(method, pathname, { devAuthEnabled = false } = {}) {
  const normalized = method === 'HEAD' ? 'GET' : method
  const routeTable = devAuthEnabled ? [...routes, ...devRoutes] : routes
  const matches = routeTable
    .map((entry) => ({ entry, params: matchPath(entry.path, pathname) }))
    .filter((match) => match.params !== null)
  if (!matches.length) return { status: 'not-found' }
  const route = matches.find(({ entry }) => entry.method === normalized)
  if (!route) return { status: 'method-not-allowed', allowed: matches.map(({ entry }) => entry.method) }
  return { status: 'found', handler: route.entry.handler, params: route.params }
}
