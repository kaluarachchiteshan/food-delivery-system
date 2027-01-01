const Dish = require('../models/Dish')
const Shop = require('../models/Shop')
const { nameKeyOf } = require('./shopName')

// The filter for dishes customers can see and order: not sold out, and from our
// own kitchens or an approved shop.
const onSale = async () => {
  const approved = await Shop.find({ status: 'approved' }).distinct('_id')
  return { available: true, $or: [{ shop: null }, { shop: { $in: approved } }] }
}

// True when one of our own kitchens already has this name.
const isHouseKitchen = async (nameKey) => {
  const names = await Dish.find({ shop: null }).distinct('restaurant')
  return names.some((name) => nameKeyOf(name) === nameKey)
}

module.exports = { onSale, isHouseKitchen }
