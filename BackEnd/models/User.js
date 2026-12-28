const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  // Stored lowercase so the same address cannot register twice in different case.
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true },
  // Staff manage orders and the menu. Never set from a request: see scripts/set-role.js.
  role: { type: String, enum: ['customer', 'staff'], default: 'customer' },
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
    lastDelivery: { address: this.lastDelivery?.address, phone: this.lastDelivery?.phone },
  };
};

module.exports = mongoose.model('User', userSchema);
