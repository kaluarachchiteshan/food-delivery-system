const mongoose = require('mongoose');

const MAX_ADDRESSES = 5;

const addressSchema = new mongoose.Schema({
  label: { type: String, required: true, trim: true, maxlength: 30 },
  address: { type: String, required: true, trim: true, maxlength: 200 },
  phone: { type: String, required: true, trim: true, maxlength: 25 },
});

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  // Stored lowercase so the same address cannot register twice in different case.
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true },
  // Goes up with every password change; older tokens stop working (see middleware/auth.js).
  tokenVersion: { type: Number, default: 0 },
  // Staff manage orders and the menu. Never set from a request: see scripts/set-role.js.
  role: { type: String, enum: ['customer', 'staff'], default: 'customer' },
  addresses: [addressSchema],
  // Filled in from the latest order, to save typing at the next checkout.
  lastDelivery: {
    address: String,
    phone: String,
  },
}, { timestamps: true });

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this.id,
    name: this.name,
    email: this.email,
    role: this.role,
    addresses: this.addresses.map(({ id, label, address, phone }) => ({ id, label, address, phone })),
    lastDelivery: { address: this.lastDelivery?.address, phone: this.lastDelivery?.phone },
  };
};

module.exports = mongoose.model('User', userSchema);
module.exports.MAX_ADDRESSES = MAX_ADDRESSES;
