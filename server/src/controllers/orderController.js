import { randomBytes, randomUUID } from 'node:crypto'
import { HttpError, readJsonBody, sendJson } from '../middleware/http.js'
import { publicUser, validateDelivery } from '../services/authService.js'
import { requireUser } from './authController.js'
import { BUILD_SLOTS, checkBuild, getSlotForPart, parsePrice } from '../../../shared/buildEngine.js'
import { listProducts } from '../services/catalogRepository.js'

const MAX_LINES = 40
const MAX_QTY = 10
const PAYMENT_METHODS = ['pay_on_delivery']

function textOr(value, fallback, maxLength) {
  const text = typeof value === 'string' ? value.trim() : ''
  return text ? text.slice(0, maxLength) : fallback
}

function resolvePartLine(raw, catalog) {
  const part = catalog.get(raw?.partId)
  if (!part) throw new HttpError(400, 'invalid_cart', 'One of the items in your cart is no longer in the catalog. Remove it and try again.')
  const qty = Number(raw?.qty)
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
    throw new HttpError(400, 'invalid_cart', `Quantities must be whole numbers between 1 and ${MAX_QTY}.`)
  }
  const unitPrice = parsePrice(part.price)
  return {
    kind: 'part',
    partId: part.id,
    name: part.name,
    category: part.category,
    specs: part.specs,
    unitPrice,
    qty,
    total: unitPrice * qty,
  }
}

function resolveBuildLine(raw, catalog, acknowledgeCompatibilityReview) {
  if (!Array.isArray(raw?.partIds) || raw.partIds.length !== BUILD_SLOTS.length) {
    throw new HttpError(400, 'invalid_build', 'A complete PC build in your cart is missing parts. Return to the PC Builder, fix it, and add it again.')
  }
  const selected = {}
  for (const partId of raw.partIds) {
    const part = catalog.get(partId)
    if (!part) throw new HttpError(400, 'invalid_build', 'A part in one of your PC builds is no longer in the catalog. Return to the PC Builder and add the build again.')
    selected[getSlotForPart(part)] = part
  }
  const result = checkBuild(selected)
  if (!result.complete || !result.noKnownConflicts) {
    throw new HttpError(400, 'invalid_build', 'A complete PC build in your cart has missing or incompatible parts. Return to the PC Builder, fix it, and add it again.')
  }
  if (result.compatibilityStatus !== 'compatible' && !acknowledgeCompatibilityReview) {
    throw new HttpError(400, 'compatibility_review_required', 'Review and acknowledge the catalog compatibility warnings before placing this build order.')
  }
  const parts = BUILD_SLOTS.map((slot) => {
    const part = selected[slot.key]
    return { id: part.id, name: part.name, category: part.category, price: parsePrice(part.price) }
  })
  return {
    kind: 'build',
    name: textOr(raw?.name, 'Complete PC build', 120),
    useCaseLabel: textOr(raw?.useCaseLabel, 'Custom', 60),
    strategyName: textOr(raw?.strategyName, 'Balanced', 60),
    parts,
    qty: 1,
    total: parts.reduce((sum, part) => sum + part.price, 0),
    compatibilityStatus: result.compatibilityStatus,
  }
}

function resolveItems(rawItems, catalog, { acknowledgeCompatibilityReview = false } = {}) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new HttpError(400, 'empty_cart', 'Your cart is empty. Add a component or a complete build before checking out.')
  }
  if (rawItems.length > MAX_LINES) {
    throw new HttpError(400, 'invalid_cart', 'Your cart has too many separate lines for one order.')
  }
  const items = rawItems.map((raw) => {
    if (raw?.kind === 'build') return resolveBuildLine(raw, catalog, acknowledgeCompatibilityReview)
    if (raw?.kind === 'part') return resolvePartLine(raw, catalog)
    throw new HttpError(400, 'invalid_cart', 'Your cart contains an unrecognized item. Remove it and try again.')
  })
  const itemCount = items.reduce((sum, item) => sum + (item.kind === 'build' ? 1 : item.qty), 0)
  const subtotal = items.reduce((sum, item) => sum + item.total, 0)
  return { items, itemCount, subtotal }
}

function createOrderRef() {
  return `FRG-${randomBytes(4).toString('hex').toUpperCase()}`
}

export function publicOrder(order) {
  return {
    id: order.id,
    ref: order.ref,
    items: order.items,
    itemCount: order.itemCount,
    subtotal: order.subtotal,
    delivery: order.delivery,
    paymentMethod: order.paymentMethod,
    status: order.status,
    createdAt: order.createdAt,
  }
}

export async function handleCreateOrder(req, res, { orderRepository, dbPool, authRepository }) {
  const { user } = await requireUser(req, authRepository)
  if (!dbPool) throw new HttpError(503, 'catalog_unavailable', 'The FORGE catalog is unavailable right now.')
  if (!orderRepository) throw new HttpError(503, 'orders_unavailable', 'The FORGE order service is unavailable right now.')
  const body = await readJsonBody(req)
  const paymentMethod = body?.paymentMethod === undefined ? 'pay_on_delivery' : body.paymentMethod
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    throw new HttpError(400, 'invalid_payment_method', 'Choose an available payment method.')
  }
  const delivery = validateDelivery(body?.delivery)
  const products = await listProducts(dbPool)
  const catalog = new Map(products.map((part) => [part.id, part]))
  const { items, itemCount, subtotal } = resolveItems(body?.items, catalog, {
    acknowledgeCompatibilityReview: body?.acknowledgeCompatibilityReview === true,
  })

  const order = {
    id: randomUUID(),
    ref: createOrderRef(),
    userId: user.id,
    items,
    itemCount,
    subtotal,
    delivery,
    paymentMethod,
    status: 'recorded',
    createdAt: new Date().toISOString(),
  }

  const profile = body?.saveToProfile === true
    ? {
      fullName: delivery.recipientName,
      phone: delivery.phone,
      country: delivery.country,
      city: delivery.city,
      areaCode: delivery.areaCode,
      address: delivery.address,
    }
    : null
  let saved
  try {
    saved = await orderRepository.createOrder(order, { profile })
  } catch (error) {
    if (error?.code === 'order_account_not_found') {
      throw new HttpError(401, 'unauthenticated', 'Please sign in to continue.')
    }
    throw error
  }

  sendJson(res, 201, { order: publicOrder(saved.order), user: publicUser(saved.user ?? user) })
}

export async function handleListOrders(req, res, { orderRepository, authRepository }) {
  const { user } = await requireUser(req, authRepository)
  if (!orderRepository) throw new HttpError(503, 'orders_unavailable', 'The FORGE order service is unavailable right now.')
  const orders = (await orderRepository.listOrdersByUser(user.id)).map(publicOrder)
  sendJson(res, 200, { orders })
}
