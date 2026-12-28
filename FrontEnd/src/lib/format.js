const lkrFormatter = new Intl.NumberFormat('en-LK', {
  style: 'currency', currency: 'LKR', currencyDisplay: 'code',
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

export const money = (value) => lkrFormatter.format(value);

export const dateTime = (value) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
export const clockTime = (value) => new Date(value).toLocaleTimeString([], { timeStyle: 'short' });

export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const PAYMENT_NOTE = 'This is a demo site: no payment is collected.';

export const STATUS_LABELS = {
  placed: 'Order placed',
  preparing: 'Being prepared',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};
