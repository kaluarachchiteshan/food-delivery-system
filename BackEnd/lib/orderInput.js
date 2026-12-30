// Checks what a customer sends when placing an order. No database access here.
const MAX_LINES = 30
const MAX_QUANTITY = 20
const PHONE_PATTERN = /^[0-9+()\-\s]{7,25}$/
const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/

const text = (value) => (typeof value === 'string' ? value.trim() : '')

// Merges repeated dishes and rejects anything that is not a whole quantity.
const readItems = (items) => {
  if (!Array.isArray(items) || items.length === 0) return { error: 'Your cart is empty.' }
  if (items.length > MAX_LINES) return { error: 'That is too many different dishes for one order.' }
  const quantities = new Map()
  for (const item of items) {
    const dishId = text(item?.dishId)
    const total = (quantities.get(dishId) || 0) + item?.quantity
    if (!dishId || !Number.isInteger(item?.quantity) || item.quantity < 1 || total > MAX_QUANTITY) {
      return { error: `Each dish needs a quantity between 1 and ${MAX_QUANTITY}.` }
    }
    quantities.set(dishId, total)
  }
  return { quantities }
}

// Shared by checkout and the saved addresses.
const readAddress = (input) => {
  const value = { address: text(input?.address), phone: text(input?.phone) }
  const digits = value.phone.replace(/\D/g, '').length
  if (value.address.length < 5 || value.address.length > 200) return { error: 'Please enter a full delivery address.' }
  if (!PHONE_PATTERN.test(value.phone) || digits < 7 || digits > 15) return { error: 'Please enter a valid phone number.' }
  return { value }
}

const readDelivery = (delivery) => {
  const name = text(delivery?.name)
  const note = text(delivery?.note)
  if (!name || name.length > 80) return { error: 'Please enter the name for the delivery.' }
  const { value, error } = readAddress(delivery)
  if (error) return { error }
  if (note.length > 300) return { error: 'Please keep the delivery note under 300 characters.' }
  return { value: { name, ...value, note } }
}

// Optional id the browser makes up per checkout, so a retry cannot order twice.
const readRequestId = (value) => (REQUEST_ID_PATTERN.test(text(value)) ? text(value) : undefined)

module.exports = { MAX_QUANTITY, readItems, readAddress, readDelivery, readRequestId, text }
