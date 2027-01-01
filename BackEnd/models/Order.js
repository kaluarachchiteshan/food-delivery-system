const mongoose = require('mongoose');
const { ORDER_STATUSES, SHOP_ORDER_STATUSES } = require('../lib/orderStatus');
const { PRICING, toRupees } = require('../lib/pricing');

// The later end of ESTIMATED_DELIVERY in routes/orders.js.
const DELIVERY_MINUTES = 35;

// Item name and price are copied into the order, so later menu changes
// never alter what a customer was charged.
const orderItemSchema = new mongoose.Schema({
  dish: { type: String, required: true },
  name: { type: String, required: true },
  restaurant: String,
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop' },
  price: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 1 },
}, { _id: false });

const statusChangeSchema = new mongoose.Schema({
  status: { type: String, enum: ORDER_STATUSES, required: true },
  at: { type: Date, required: true },
  // The account that made the change.
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { _id: false });

// One entry for every registered shop that cooks a part of the order.
const shopPartSchema = new mongoose.Schema({
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  status: { type: String, enum: SHOP_ORDER_STATUSES, default: 'waiting' },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // Sent by the browser; the same id twice is a retry of the same checkout.
  requestId: String,
  items: { type: [orderItemSchema], required: true },
  shops: [shopPartSchema],
  // Orders without a currency are from before prices moved to rupees (see lib/pricing.js).
  currency: String,
  coupon: String,
  subtotal: { type: Number, required: true },
  deliveryFee: { type: Number, required: true },
  tax: { type: Number, required: true },
  discount: { type: Number, required: true },
  total: { type: Number, required: true },
  delivery: {
    name: { type: String, required: true },
    address: { type: String, required: true },
    phone: { type: String, required: true },
    note: String,
  },
  status: { type: String, enum: ORDER_STATUSES, default: 'placed' },
  statusHistory: [statusChangeSchema],
  eta: String,
  reviewedAt: Date,
}, { timestamps: true });

// A customer's order list, and the staff list of open orders.
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: 1 });
// A shop's own orders.
orderSchema.index({ 'shops.shop': 1, createdAt: -1 });
// The staff report.
orderSchema.index({ createdAt: -1 });
orderSchema.index(
  { user: 1, requestId: 1 },
  { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } },
);

orderSchema.methods.toPublic = function toPublic() {
  const amount = (value) => toRupees(value, this.currency);
  return {
    id: this.id,
    orderNumber: this.orderNumber,
    items: this.items.map(({ dish, name, restaurant, price, quantity }) => ({
      dish, name, restaurant, price: amount(price), quantity,
    })),
    itemCount: this.items.reduce((count, item) => count + item.quantity, 0),
    currency: PRICING.currency,
    coupon: this.coupon,
    subtotal: amount(this.subtotal),
    deliveryFee: amount(this.deliveryFee),
    tax: amount(this.tax),
    discount: amount(this.discount),
    total: amount(this.total),
    delivery: {
      name: this.delivery.name,
      address: this.delivery.address,
      phone: this.delivery.phone,
      note: this.delivery.note,
    },
    status: this.status,
    statusHistory: this.statusHistory.map(({ status, at }) => ({ status, at })),
    eta: this.eta,
    dueAt: new Date(this.createdAt.getTime() + DELIVERY_MINUTES * 60000),
    canReview: this.status === 'delivered' && !this.reviewedAt,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('Order', orderSchema);
