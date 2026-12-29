function copy(value) {
  return structuredClone(value)
}

export function createMemoryOrderRepository(authRepository) {
  const orders = []
  return {
    orders,

    async createOrder(order, { profile = null } = {}) {
      const savedUser = profile
        ? await authRepository.updateProfile(order.userId, profile)
        : null
      if (profile && !savedUser) {
        const error = new Error('The account no longer exists.')
        error.code = 'order_account_not_found'
        throw error
      }
      const storedOrder = copy(order)
      orders.push(storedOrder)
      return { order: copy(storedOrder), user: savedUser }
    },

    async listOrdersByUser(userId) {
      return orders
        .filter((order) => order.userId === userId)
        .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt))
        .map(copy)
    },
  }
}
