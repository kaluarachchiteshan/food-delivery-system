import { useState } from 'react';
import { api } from '../api';
import { STATUS_LABELS, clockTime, dateTime, money } from '../lib/format';
import { useLiveData } from '../lib/useLiveData';
import ConfirmButton from './ConfirmButton';
import Dialog from './Dialog';
import Icon from './Icon';

const STEPS = ['placed', 'preparing', 'on_the_way', 'delivered'];

function OrderProgress({ order }) {
  const reached = STEPS.indexOf(order.status);
  const times = Object.fromEntries(order.statusHistory.map(({ status, at }) => [status, at]));
  return (
    <ol className="order-progress" aria-label={`Status: ${STATUS_LABELS[order.status]}`}>
      {STEPS.map((step, index) => (
        <li key={step} className={index <= reached ? 'is-done' : ''} aria-current={index === reached ? 'step' : undefined}>
          <span>{STATUS_LABELS[step]}</span>
          {times[step] && <small>{clockTime(times[step])}</small>}
        </li>
      ))}
    </ol>
  );
}

function OrderCard({ order, onCancel, onReorder }) {
  const [busy, setBusy] = useState(false);
  const isOpen = !['delivered', 'cancelled'].includes(order.status);
  const cancel = async () => {
    setBusy(true);
    await onCancel(order);
    setBusy(false);
  };

  return (
    <li className="order-card">
      <div className="order-card-top">
        <strong>#{order.orderNumber}</strong>
        <span className={`order-status status-${order.status}`}>{STATUS_LABELS[order.status] || order.status}</span>
      </div>
      <small>{dateTime(order.createdAt)}</small>
      {isOpen && <OrderProgress order={order} />}
      <p>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}</p>
      <details className="order-breakdown">
        <summary>Order details</summary>
        <div className="totals">
          {order.items.map((item) => (
            <div key={item.dish}><span>{item.quantity} × {item.name}</span><span>{money(item.price * item.quantity)}</span></div>
          ))}
          <div><span>Delivery</span><span>{order.deliveryFee === 0 ? 'Free' : money(order.deliveryFee)}</span></div>
          <div><span>Tax</span><span>{money(order.tax)}</span></div>
          {order.discount > 0 && <div><span>Discount ({order.coupon})</span><span>−{money(order.discount)}</span></div>}
        </div>
        <small>{order.delivery.name} · {order.delivery.phone}{order.delivery.note && ` · “${order.delivery.note}”`}</small>
      </details>
      <div className="order-card-bottom">
        <span>{order.delivery.address}</span>
        <strong>{money(order.total)}</strong>
      </div>
      <div className="order-actions">
        <button type="button" className="quiet-button" onClick={() => onReorder(order)}>Order again</button>
        {order.status === 'placed' && (
          <ConfirmButton question="Cancel this order?" confirmLabel="Yes, cancel" onConfirm={cancel} disabled={busy}>Cancel order</ConfirmButton>
        )}
      </div>
    </li>
  );
}

export default function OrdersDrawer({ token, onClose, onBrowse, onReorder, onSignedOut, notify }) {
  const { status, data, error, reload } = useLiveData('/api/orders', token, onSignedOut);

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

  return (
    <Dialog label="Your orders" className="cart-drawer" onClose={onClose}>
      <div className="drawer-header">
        <h2>Your orders</h2>
        <button type="button" className="close-button" onClick={onClose} aria-label="Close orders"><Icon name="close" size={18} /></button>
      </div>
      {status === 'loading' && <p className="orders-note">Loading your orders...</p>}
      {status === 'error' && (
        <div className="empty-cart" role="alert">
          <h3>We couldn’t load your orders.</h3>
          <p>{error}</p>
          <button type="button" className="primary-button" onClick={reload}>Try again</button>
        </div>
      )}
      {status === 'ready' && !data.orders.length && (
        <div className="empty-cart">
          <span aria-hidden="true">🧾</span>
          <h3>No orders yet.</h3>
          <p>Your orders will show up here.</p>
          <button type="button" className="primary-button" onClick={onBrowse}>Explore the menu <Icon name="arrow" size={18} /></button>
        </div>
      )}
      {status === 'ready' && data.orders.length > 0 && (
        <ol className="order-list">
          {data.orders.map((order) => <OrderCard key={order.id} order={order} onCancel={cancel} onReorder={onReorder} />)}
        </ol>
      )}
    </Dialog>
  );
}
