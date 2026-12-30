const formatter = (digits) => new Intl.NumberFormat('en-LK', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const whole = formatter(0);
const withCents = formatter(2);

// "Rs. 5,400", and cents only when there are any.
export const money = (value) => `Rs. ${(Number.isInteger(value) ? whole : withCents).format(value)}`;

export const dateTime = (value) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
export const clockTime = (value) => new Date(value).toLocaleTimeString([], { timeStyle: 'short' });
export const shortDate = (value) => new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });

export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const firstName = (name = '') => name.trim().split(/\s+/)[0];

export const PAYMENT_NOTE = 'This is a demo site: no payment is collected.';

export const ORDER_STEPS = ['placed', 'preparing', 'on_the_way', 'delivered'];

export const STATUS_LABELS = {
  placed: 'Order placed',
  preparing: 'Being prepared',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const isOpen = (order) => !['delivered', 'cancelled'].includes(order.status);
