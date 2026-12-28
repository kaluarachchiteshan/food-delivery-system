import { useState } from 'react';
import { api } from '../api';
import { STATUS_LABELS, dateTime, money, plural } from '../lib/format';
import { useLiveData } from '../lib/useLiveData';
import ConfirmButton from './ConfirmButton';
import Dialog from './Dialog';
import Icon from './Icon';

const STEP_ACTIONS = { preparing: 'Start preparing', on_the_way: 'Send out for delivery', delivered: 'Mark as delivered' };

function LoadState({ status, error, reload }) {
  if (status === 'loading') return <p className="orders-note">Loading...</p>;
  if (status !== 'error') return null;
  return (
    <div className="empty-cart" role="alert">
      <p>{error}</p>
      <button type="button" className="primary-button" onClick={reload}>Try again</button>
    </div>
  );
}

function StaffOrder({ order, onMove }) {
  const [busy, setBusy] = useState(false);
  const next = order.nextStatuses.find((status) => status !== 'cancelled');
  const move = async (status) => {
    setBusy(true);
    await onMove(order, status);
    setBusy(false);
  };

  return (
    <li className="order-card">
      <div className="order-card-top">
        <strong>#{order.orderNumber}</strong>
        <span className={`order-status status-${order.status}`}>{STATUS_LABELS[order.status]}</span>
      </div>
      <small>{dateTime(order.createdAt)}</small>
      <ul className="staff-items">
        {order.items.map((item) => <li key={item.dish}><b>{item.quantity} ×</b> {item.name} <small>{item.restaurant}</small></li>)}
      </ul>
      {order.delivery.note && <p className="staff-note">“{order.delivery.note}”</p>}
      <div className="order-card-bottom">
        <span>{order.delivery.name} · <a href={`tel:${order.delivery.phone.replace(/[^\d+]/g, '')}`}>{order.delivery.phone}</a><br />{order.delivery.address}</span>
        <strong>{money(order.total)}</strong>
      </div>
      {next && (
        <div className="order-actions">
          <button type="button" className="primary-button" onClick={() => move(next)} disabled={busy}>{STEP_ACTIONS[next]}</button>
          {order.nextStatuses.includes('cancelled') && (
            <ConfirmButton question="Cancel this order?" confirmLabel="Yes, cancel" onConfirm={() => move('cancelled')} disabled={busy}>Cancel order</ConfirmButton>
          )}
        </div>
      )}
    </li>
  );
}

function StaffOrders({ token, onSignedOut, notify }) {
  const { status, data, error, reload } = useLiveData('/api/staff/orders', token, onSignedOut);

  const move = async (order, nextStatus) => {
    try {
      await api(`/api/staff/orders/${order.id}`, { method: 'PATCH', token, body: { status: nextStatus } });
      notify(`#${order.orderNumber}: ${STATUS_LABELS[nextStatus].toLowerCase()}`);
    } catch (failure) {
      if (failure.status === 401) return onSignedOut(failure.message);
      notify(failure.message, 'error');
    }
    return reload();
  };

  if (status !== 'ready') return <LoadState status={status} error={error} reload={reload} />;
  return (
    <>
      <h3 className="staff-heading">Open orders ({data.active.length})</h3>
      {data.active.length
        ? <ol className="order-list">{data.active.map((order) => <StaffOrder key={order.id} order={order} onMove={move} />)}</ol>
        : <p className="orders-note">No open orders. New ones appear here by themselves.</p>}
      {data.recent.length > 0 && (
        <>
          <h3 className="staff-heading">Recently closed</h3>
          <ol className="order-list">{data.recent.map((order) => <StaffOrder key={order.id} order={order} onMove={move} />)}</ol>
        </>
      )}
    </>
  );
}

function StaffMenu({ token, onSignedOut, notify }) {
  const { status, data, error, reload } = useLiveData('/api/staff/dishes', token, onSignedOut);
  const [saving, setSaving] = useState('');

  const toggle = async (dish) => {
    setSaving(dish.id);
    try {
      await api(`/api/staff/dishes/${encodeURIComponent(dish.id)}`, { method: 'PATCH', token, body: { available: !dish.available } });
      notify(`${dish.name} is ${dish.available ? 'sold out' : 'back on the menu'}`);
      await reload();
    } catch (failure) {
      if (failure.status === 401) onSignedOut(failure.message);
      else notify(failure.message, 'error');
    }
    setSaving('');
  };

  if (status !== 'ready') return <LoadState status={status} error={error} reload={reload} />;
  return (
    <>
      <p className="orders-note">{plural(data.dishes.filter((dish) => dish.available).length, 'dish', 'dishes')} on the menu. Sold-out dishes are hidden from customers.</p>
      <ul className="staff-dishes">
        {data.dishes.map((dish) => (
          <li key={dish.id}>
            <span><strong>{dish.name}</strong><small>{dish.restaurant} · {money(dish.price)}</small></span>
            <button
              type="button"
              role="switch"
              aria-checked={dish.available}
              aria-label={`${dish.name} available`}
              className="switch"
              disabled={saving === dish.id}
              onClick={() => toggle(dish)}
            ><i />{dish.available ? 'Available' : 'Sold out'}</button>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function StaffDrawer({ token, onClose, onSignedOut, notify }) {
  const [tab, setTab] = useState('orders');
  const Panel = tab === 'orders' ? StaffOrders : StaffMenu;
  return (
    <Dialog label="Restaurant staff" className="cart-drawer staff-drawer" onClose={onClose}>
      <div className="drawer-header">
        <h2>Kitchen desk</h2>
        <button type="button" className="close-button" onClick={onClose} aria-label="Close kitchen desk"><Icon name="close" size={18} /></button>
      </div>
      <div className="staff-tabs" role="group" aria-label="Kitchen desk sections">
        <button type="button" aria-pressed={tab === 'orders'} onClick={() => setTab('orders')}>Orders</button>
        <button type="button" aria-pressed={tab === 'menu'} onClick={() => setTab('menu')}>Menu</button>
      </div>
      <Panel token={token} onSignedOut={onSignedOut} notify={notify} />
    </Dialog>
  );
}
