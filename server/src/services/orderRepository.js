import { randomUUID } from 'node:crypto'
import { updateAccountProfile } from './authRepository.js'
import { withTransaction } from './withTransaction.js'

const ORDER_COLUMNS = `
  id, public_ref, account_id, item_count, subtotal, payment_method, status,
  delivery_snapshot, created_at
`
const ORDER_HISTORY_COLUMNS = `
  o.id, o.public_ref, o.account_id, o.item_count, o.subtotal, o.payment_method,
  o.status, o.delivery_snapshot, o.created_at
`

export class OrderAccountNotFoundError extends Error {
  constructor() {
    super('The account no longer exists.')
    this.name = 'OrderAccountNotFoundError'
    this.code = 'order_account_not_found'
  }
}

function toOrder(row, items) {
  return {
    id: row.id,
    ref: row.public_ref,
    userId: row.account_id,
    items,
    itemCount: row.item_count,
    subtotal: Number(row.subtotal),
    delivery: row.delivery_snapshot,
    paymentMethod: row.payment_method,
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
  }
}

function itemUnitPrice(item) {
  return item.kind === 'part' ? item.unitPrice : item.total
}

export function createOrderRepository(pool) {
  return {
    async createOrder(order, { profile = null } = {}) {
      return withTransaction(pool, async (client) => {
        let updatedUser = null
        if (profile) {
          updatedUser = await updateAccountProfile(client, order.userId, profile)
          if (!updatedUser) throw new OrderAccountNotFoundError()
        }

        const inserted = await client.query(
          `INSERT INTO orders (
            id, public_ref, account_id, item_count, subtotal, payment_method, status,
            delivery_snapshot, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING ${ORDER_COLUMNS}`,
          [
            order.id,
            order.ref,
            order.userId,
            order.itemCount,
            order.subtotal,
            order.paymentMethod,
            order.status,
            order.delivery,
            order.createdAt,
          ],
        )

        for (const [index, item] of order.items.entries()) {
          await client.query(
            `INSERT INTO order_items (
              id, order_id, line_number, item_kind, quantity, unit_price, line_total, item_snapshot
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              randomUUID(),
              order.id,
              index + 1,
              item.kind,
              item.qty,
              itemUnitPrice(item),
              item.total,
              item,
            ],
          )
        }

        return {
          order: toOrder(inserted.rows[0], order.items),
          user: updatedUser,
        }
      })
    },

    async listOrdersByUser(userId) {
      const { rows } = await pool.query(
        `SELECT
          ${ORDER_HISTORY_COLUMNS},
          COALESCE(
            jsonb_agg(oi.item_snapshot ORDER BY oi.line_number)
              FILTER (WHERE oi.id IS NOT NULL),
            '[]'::jsonb
          ) AS items
        FROM orders o
        LEFT JOIN order_items oi ON oi.order_id = o.id
        WHERE o.account_id = $1
        GROUP BY o.id
        ORDER BY o.created_at DESC, o.id DESC`,
        [userId],
      )
      return rows.map((row) => toOrder(row, row.items))
    },
  }
}
