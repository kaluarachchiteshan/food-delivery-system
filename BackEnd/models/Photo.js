const mongoose = require('mongoose');

// A dish photo that a shop uploaded. Kept in MongoDB, so the containers stay
// without files of their own. A new photo gets a new id and is never changed.
const photoSchema = new mongoose.Schema({
  shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
  type: { type: String, required: true },
  data: { type: Buffer, required: true },
}, { timestamps: true });

module.exports = mongoose.model('Photo', photoSchema);
