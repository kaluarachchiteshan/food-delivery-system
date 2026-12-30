import { useState } from 'react';
import { api } from '../api';
import { STATUS_LABELS, clockTime, dateTime, isOpen, money } from '../lib/format';
import ConfirmButton from './ConfirmButton';
import Dialog from './Dialog';
import DrawerHeader from './DrawerHeader';
import OrderProgress from './OrderProgress';
import { StarInput } from './Stars';

function RateOrder({ order, onRate, onCancel }) {
  const [ratings, setRatings] = useState({});
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const change = (dish, value) => setRatings((current) => ({ ...current, [dish]: { ...current[dish], ...value } }));

  const submit = async (event) => {
    event.preventDefault();
    const reviews = Object.entries(ratings)
      .filter(([, review]) => review.rating)
      .map(([dishId, review]) => ({ dishId, rating: review.rating, comment: review.comment }));
    if (!reviews.length) return setError('Please choose the stars for at least one dish.');
    setSending(true);
    setError('');
    const failure = await onRate(order, reviews);
    if (failure) {
      setError(failure);
      setSending(false);
    }
    return undefined;
  };

  return (
    <form className="rate-form" onSubmit={submit}>
      {order.items.map((item) => (
        <div key={item.dish}>
          <StarInput
            name={`${order.id}-${item.dish}`}
            legend={item.name}
            value={ratings[item.dish]?.rating ?? 0}
            onChange={(rating) => change(item.dish, { rating })}
          />
          {ratings[item.dish]?.rating && (
            <textarea
              rows="2"
              maxLength={400}
              aria-label={`Comment about ${item.name}`}
              placeholder="What did you think? (optional)"
              value={ratings[item.dish]?.comment ?? ''}
              onChange={(event) => change(item.dish, { comment: event.target.value })}
            />
          )}
        </div>
      ))}
      <p className="muted small">Your first name is shown with your review.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="button-row">
        <button type="submit" className="primary-button is-small" disabled={sending}>{sending ? 'Sending...' : 'Send rating'}</button>
        <button type="button" className="quiet-button" onClick={onCancel}>Not now</button>
      </div>
    </form>
  );
}

function OrderCard({ order, onCancel, onReorder, onRate }) {
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(false);
  const cancel = async () => {
    setBusy(true);
    await onCancel(order);
    setBusy(false);
  };

  return (
    <li className="order-card">
      <div className="order-top">
        <div><strong>#{order.orderNumber}</strong><small>{dateTime(order.createdAt)}</small></div>
        <span className={`status status-${order.status}`}>{STATUS_LABELS[order.status] || order.status}</span>
      </div>
      {isOpen(order) && (
        <>
          <OrderProgress order={order} />
          <p className="order-due">Expected by <strong>{clockTime(order.dueAt)}</strong> at {order.delivery.address}</p>
        </>
      )}
      <ul className="order-items">
        {order.items.map((item) => <li key={item.dish}><span>{item.quantity} × {item.name}</span><span>{money(item.price * item.quantity)}</span></li>)}
      </ul>
      <details>
        <summary>Costs and delivery</summary>
        <div className="totals">
          <div><span>Subtotal</span><span>{money(order.subtotal)}</span></div>
          <div><span>Delivery</span><span>{order.deliveryFee === 0 ? 'Free' : money(order.deliveryFee)}</span></div>
          <div><span>Tax</span><span>{money(order.tax)}</span></div>
          {order.discount > 0 && <div><span>Discount ({order.coupon})</span><span>−{money(order.discount)}</span></div>}
        </div>
        <p className="muted small">{order.delivery.name} · {order.delivery.phone}<br />{order.delivery.address}{order.delivery.note && <><br />“{order.delivery.note}”</>}</p>
      </details>
      <div className="order-total"><span>Total</span><strong>{money(order.total)}</strong></div>
      {rating && order.canReview ? <RateOrder order={order} onRate={onRate} onCancel={() => setRating(false)} /> : (
        <div className="button-row">
          {order.canReview && <button type="button" className="primary-button is-small" onClick={() => setRating(true)}>Rate your food</button>}
          <button type="button" className="quiet-button" onClick={() => onReorder(order)}>Order again</button>
          {order.status === 'placed' && (
            <ConfirmButton question="Cancel this order?" confirmLabel="Yes, cancel" onConfirm={cancel} disabled={busy}>Cancel order</ConfirmButton>
          )}
        </div>
      )}
    </li>
  );
}

// `orders` is the live first page (see useLiveData in App); older pages load on request.
export default function OrdersDrawer({ orders, token, onClose, onBrowse, onReorder, onSignedOut, notify }) {
  const { status, data, error, reload } = orders;
  const [older, setOlder] = useState({ orders: [], next: undefined, loading: false });

  const cancel = async (order) => {
    try {
      await api(`/api/orders/${order.id}/cancel`, { method: 'POST', token });
      notify(`Order #${order.orderNumber} cancelled`);
    } catch (failure) {
      if (failure.status === 401) return onSignedOut(failure.message);
      notify(failure.message, 'error');
    }
    return reload();
  };

  // Answers with an error message, or nothing when it worked.
  const rate = async (order, reviews) => {
    try {
      const { order: rated } = await api(`/api/orders/${order.id}/reviews`, { method: 'POST', token, body: { reviews } });
      setOlder((current) => ({ ...current, orders: current.orders.map((item) => (item.id === rated.id ? rated : item)) }));
      notify('Thank you for rating your food!');
      await reload();
      return '';
    } catch (failure) {
      if (failure.status === 401) onSignedOut(failure.message);
      return failure.message;
    }
  };

  const next = older.next === undefined ? data?.next : older.next;
  const loadOlder = async () => {
    setOlder((current) => ({ ...current, loading: true }));
    try {
      const page = await api(`/api/orders?before=${encodeURIComponent(next)}`, { token });
      setOlder((current) => ({ orders: [...current.orders, ...page.orders], next: page.next, loading: false }));
    } catch (failure) {
      if (failure.status === 401) return onSignedOut(failure.message);
      setOlder((current) => ({ ...current, loading: false }));
      notify(failure.message, 'error');
    }
    return undefined;
  };

  // A new order moves the last one of the live page into the older ones: show it once.
  const live = data?.orders ?? [];
  const shown = [...live, ...older.orders.filter((order) => !live.some((item) => item.id === order.id))];

  return (
    <Dialog label="Your orders" className="drawer" onClose={onClose}>
      <DrawerHeader title="Your orders" onClose={onClose} closeLabel="Close orders" />
      <div className="drawer-body">
        {status === 'loading' && <p className="muted">Loading your orders...</p>}
        {status === 'error' && (
          <div className="empty" role="alert">
            <h3>We couldn’t load your orders</h3>
            <p>{error}</p>
            <button type="button" className="primary-button" onClick={reload}>Try again</button>
          </div>
        )}
        {status === 'ready' && !shown.length && (
          <div className="empty">
            <h3>No orders yet</h3>
            <p>Once you order, you can follow it here step by step.</p>
            <button type="button" className="primary-button" onClick={onBrowse}>See the menu</button>
          </div>
        )}
        {status === 'ready' && shown.length > 0 && (
          <>
            <ol className="order-list">
              {shown.map((order) => <OrderCard key={order.id} order={order} onCancel={cancel} onReorder={onReorder} onRate={rate} />)}
            </ol>
            {next && <button type="button" className="quiet-button is-wide" onClick={loadOlder} disabled={older.loading}>{older.loading ? 'Loading...' : 'Show older orders'}</button>}
          </>
        )}
      </div>
    </Dialog>
  );
}
