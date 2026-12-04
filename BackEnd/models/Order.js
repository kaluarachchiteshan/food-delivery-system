const mongoose = require('mongoose');

// Item name and price are copied into the order, so later menu changes
// never alter what a customer was charged.
const orderItemSchema = new mongoose.Schema({
  dish: { type: String, required: true },
  name: { type: String, required: true },
  restaurant: String,
  price: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 1 },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: { type: [orderItemSchema], required: true },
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
  status: {
    type: String,
    enum: ['placed', 'preparing', 'on_the_way', 'delivered', 'cancelled'],
    default: 'placed',
  },
  eta: String,
}, { timestamps: true });

orderSchema.methods.toPublic = function toPublic() {
  return {
    id: this.id,
    orderNumber: this.orderNumber,
    items: this.items.map(({ dish, name, restaurant, price, quantity }) => ({ dish, name, restaurant, price, quantity })),
    itemCount: this.items.reduce((count, item) => count + item.quantity, 0),
    coupon: this.coupon,
    subtotal: this.subtotal,
    deliveryFee: this.deliveryFee,
    tax: this.tax,
    discount: this.discount,
    total: this.total,
    delivery: {
      name: this.delivery.name,
      address: this.delivery.address,
      phone: this.delivery.phone,
      note: this.delivery.note,
    },
    status: this.status,
    eta: this.eta,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('Order', orderSchema);
