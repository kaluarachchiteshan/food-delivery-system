// Checks what a shop owner sends. No database access here.
const { readAddress, text } = require('./orderInput')
const { nameKeyOf } = require('./shopName')

const CATEGORIES = ['Rice & curry', 'Pizza', 'Burgers', 'Pasta', 'Comfort food', 'Healthy', 'Breakfast', 'Sides', 'Desserts', 'Drinks']
const TIMES = ['10–15 min', '15–25 min', '20–30 min', '25–35 min', '35–45 min']
const MAX_PRICE = 100000

const readShop = (body) => {
  const name = text(body?.name).replace(/\s+/g, ' ')
  const nameKey = nameKeyOf(name)
  if (name.length < 2 || name.length > 60 || !nameKey) return { error: 'Please enter a shop name of 2 to 60 characters.' }
  const contact = readAddress(body)
  return contact.error ? contact : { value: { name, nameKey, ...contact.value } }
}

const DISH_FIELDS = {
  name: (value) => {
    const name = text(value)
    return !name || name.length > 60 ? { error: 'Please enter a dish name of at most 60 characters.' } : { value: name }
  },
  description: (value) => {
    const description = text(value)
    return !description || description.length > 200
      ? { error: 'Please enter a description of at most 200 characters.' }
      : { value: description }
  },
  price: (value) => (
    !Number.isInteger(value) || value < 1 || value > MAX_PRICE
      ? { error: `Please enter a price in whole rupees, up to ${MAX_PRICE}.` }
      : { value }
  ),
  category: (value) => (CATEGORIES.includes(value) ? { value } : { error: 'Please choose a category from the list.' }),
  time: (value) => (TIMES.includes(value) ? { value } : { error: 'Please choose a delivery time from the list.' }),
}

const readDish = (body, names) => {
  const value = {}
  for (const name of names) {
    const field = DISH_FIELDS[name](body?.[name])
    if (field.error) return field
    value[name] = field.value
  }
  return { value }
}

// Every field is needed for a new dish.
const readNewDish = (body) => readDish(body, Object.keys(DISH_FIELDS))

// Only the fields that were sent, and `available`.
const readDishChanges = (body) => {
  const { value, error } = readDish(body, Object.keys(DISH_FIELDS).filter((name) => body?.[name] !== undefined))
  if (error) return { error }
  if (body?.available !== undefined) {
    if (typeof body.available !== 'boolean') return { error: 'Send available as true or false.' }
    value.available = body.available
  }
  return Object.keys(value).length ? { value } : { error: 'There is nothing to change.' }
}

// The type of an image from its first bytes. What the browser claims is not trusted,
// because the photo is served to other people later.
const imageType = (data) => {
  if (!Buffer.isBuffer(data) || data.length < 12) return null
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg'
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

module.exports = { CATEGORIES, TIMES, readShop, readNewDish, readDishChanges, imageType }
