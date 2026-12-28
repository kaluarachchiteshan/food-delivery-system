import { readStored, store } from './storage';

// The cart is a list of { id, quantity }. Names and prices always come from the
// current menu, so a saved cart never shows an old price.
export const MAX_QUANTITY = 20; // the server's limit per dish

export const readCart = () => {
  const saved = readStored('crave-cart', []);
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((line) => typeof line?.id === 'string' && Number.isInteger(line.quantity) && line.quantity > 0)
    .map(({ id, quantity }) => ({ id, quantity: Math.min(quantity, MAX_QUANTITY) }));
};

export const saveCart = (cart) => store('crave-cart', cart);

// Adds (or with a negative amount, removes) portions of one dish.
export const changeLine = (cart, id, amount) => {
  const lines = cart.some((line) => line.id === id) ? cart : [...cart, { id, quantity: 0 }];
  return lines
    .map((line) => (line.id === id ? { ...line, quantity: Math.min(line.quantity + amount, MAX_QUANTITY) } : line))
    .filter((line) => line.quantity > 0);
};

const roundCents = (value) => Math.round(value * 100) / 100;

// An estimate with the server's rules; the server recalculates when the order is placed.
export const estimateTotals = (items, pricing, coupon) => {
  const subtotal = roundCents(items.reduce((sum, item) => sum + item.price * item.quantity, 0));
  const delivery = subtotal === 0 || subtotal >= pricing.freeDeliveryAt ? 0 : pricing.deliveryFee;
  const tax = roundCents(subtotal * pricing.taxRate);
  const discount = coupon ? roundCents(subtotal * (coupon.percentOff / 100)) : 0;
  return { subtotal, delivery, tax, discount, total: roundCents(subtotal + delivery + tax - discount) };
};
