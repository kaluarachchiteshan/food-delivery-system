// The life of an order. Each status lists where staff may move it next.
const NEXT_STATUSES = {
  placed: ['preparing', 'cancelled'],
  preparing: ['on_the_way', 'cancelled'],
  on_the_way: ['delivered'],
  delivered: [],
  cancelled: [],
}

const ORDER_STATUSES = Object.keys(NEXT_STATUSES)
const ACTIVE_STATUSES = ORDER_STATUSES.filter((status) => NEXT_STATUSES[status].length > 0)

// Preparing the part of an order that one shop cooks. Staff deliver the order.
const NEXT_SHOP_STATUS = { waiting: 'preparing', preparing: 'ready', ready: null }
const SHOP_ORDER_STATUSES = Object.keys(NEXT_SHOP_STATUS)

// Statuses an order may be in right before it becomes `status`.
const statusesBefore = (status) => ORDER_STATUSES.filter((from) => NEXT_STATUSES[from].includes(status))

module.exports = { ORDER_STATUSES, ACTIVE_STATUSES, NEXT_STATUSES, NEXT_SHOP_STATUS, SHOP_ORDER_STATUSES, statusesBefore }
