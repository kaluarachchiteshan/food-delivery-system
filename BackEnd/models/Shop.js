const mongoose = require('mongoose');

const SHOP_STATUSES = ['pending', 'approved', 'rejected'];

// A kitchen that someone registered on the site. Its dishes are on the menu only
// while it is approved (see lib/shops.js). The kitchens in data/menu.js have no shop.
const shopSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  // "Amma's Kitchen" -> "amma-s-kitchen". The page address of a kitchen is made the
  // same way, so two shops with the same key would share one page.
  nameKey: { type: String, required: true, unique: true },
  address: { type: String, required: true, trim: true, maxlength: 200 },
  phone: { type: String, required: true, trim: true, maxlength: 25 },
  status: { type: String, enum: SHOP_STATUSES, default: 'pending' },
  // Why staff said no, shown to the owner.
  reason: { type: String, maxlength: 300 },
}, { timestamps: true });

shopSchema.index({ status: 1, createdAt: 1 });

shopSchema.methods.toPublic = function toPublic() {
  return {
    id: this.id,
    name: this.name,
    address: this.address,
    phone: this.phone,
    status: this.status,
    reason: this.reason,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('Shop', shopSchema);
