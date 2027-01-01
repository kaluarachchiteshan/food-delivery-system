import { useState } from 'react';
import { api } from '../api';
import { STATUS_LABELS, clockTime, dateTime, money, plural } from '../lib/format';
import { useLiveData } from '../lib/useLiveData';
import AvailableSwitch from './AvailableSwitch';
import ConfirmButton from './ConfirmButton';
import Dialog from './Dialog';
import DrawerHeader from './DrawerHeader';
import FoodImage from './FoodImage';
import Icon from './Icon';
import LoadState from './LoadState';
import SalesReport from './SalesReport';
import StaffShops from './StaffShops';

const COLUMNS = { placed: 'New', preparing: 'Preparing', on_the_way: 'On the way' };
const SHOP_LABELS = { waiting: 'not started', preparing: 'preparing', ready: 'ready' };
const STEP_ACTIONS = { preparing: 'Start preparing', on_the_way: 'Send out', delivered: 'Delivered' };

function Ticket({ order, onMove }) {
  const [busy, setBusy] = useState(false);
  const next = order.nextStatuses.find((status) => status !== 'cancelled');
  const move = async (status) => {
    setBusy(true);
    await onMove(order, status);
    setBusy(false);
  };

  return (
    <li className="ticket">
      <div className="ticket-top"><strong>#{order.orderNumber}</strong><span>{clockTime(order.createdAt)}, due {clockTime(order.dueAt)}</span></div>
      <ul className="ticket-items">
        {order.items.map((item) => <li key={item.dish}><b>{item.quantity}×</b><span>{item.name}<small>{item.restaurant}</small></span></li>)}
      </ul>
      {order.shops.length > 0 && ['placed', 'preparing'].includes(order.status) && (
        <p className="small">{order.shops.map((shop) => `${shop.name}: ${SHOP_LABELS[shop.status]}`).join(', ')}</p>
      )}
      {order.delivery.note && <p className="ticket-note">{order.delivery.note}</p>}
      <p className="ticket-to">
        {order.delivery.name} · <a href={`tel:${order.delivery.phone.replace(/[^\d+]/g, '')}`}>{order.delivery.phone}</a><br />{order.delivery.address}
      </p>
      <p className="ticket-total">{money(order.total)}</p>
      <div className="button-row">
        <button type="button" className="primary-button is-small" onClick={() => move(next)} disabled={busy}>{STEP_ACTIONS[next]}</button>
        {order.nextStatuses.includes('cancelled') && (
          <ConfirmButton question="Cancel this order?" confirmLabel="Yes, cancel" onConfirm={() => move('cancelled')} disabled={busy}>Cancel</ConfirmButton>
        )}
      </div>
    </li>
  );
}

function StaffOrders({ token, onSignedOut, notify }) {
  const { status, data, error, reload } = useLiveData('/api/staff/orders', token, onSignedOut, 'orders');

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
      <div className="board">
        {Object.entries(COLUMNS).map(([step, title]) => {
          const orders = data.active.filter((order) => order.status === step);
          return (
            <section key={step}>
              <h3>{title} <span>{orders.length}</span></h3>
              {orders.length
                ? <ol>{orders.map((order) => <Ticket key={order.id} order={order} onMove={move} />)}</ol>
                : <p className="muted small">{step === 'placed' ? 'New orders appear here by themselves.' : 'Nothing here.'}</p>}
            </section>
          );
        })}
      </div>
      {data.recent.length > 0 && (
        <section className="closed-orders">
          <h3>Recently closed</h3>
          <ul>
            {data.recent.map((order) => (
              <li key={order.id}>
                <strong>#{order.orderNumber}</strong>
                <span>{dateTime(order.createdAt)}</span>
                <span>{plural(order.itemCount, 'item')}</span>
                <span>{money(order.total)}</span>
                <span className={`status status-${order.status}`}>{STATUS_LABELS[order.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function DishEditor({ dish, onSave, onDone }) {
  const [fields, setFields] = useState({ name: dish.name, price: String(dish.price), description: dish.description });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (name) => ({ value: fields[name], onChange: (event) => setFields((current) => ({ ...current, [name]: event.target.value })) });
  const { original } = dish;
  const isOriginal = fields.name === original.name && Number(fields.price) === original.price && fields.description === original.description;

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const failure = await onSave(dish, { ...fields, price: Number(fields.price) });
    setBusy(false);
    if (failure) setError(failure);
    else onDone();
  };

  return (
    <form className="form dish-editor" onSubmit={submit}>
      <label>Name<input {...field('name')} maxLength={60} required /></label>
      <label>Price in rupees<input {...field('price')} type="number" min="1" max="100000" step="1" required /></label>
      <label className="is-full">Description<textarea {...field('description')} rows="2" maxLength={200} required /></label>
      {error && <p className="form-error is-full" role="alert">{error}</p>}
      <div className="button-row is-full">
        <button type="submit" className="primary-button is-small" disabled={busy}>Save dish</button>
        <button type="button" className="quiet-button" onClick={onDone}>Cancel</button>
        {!isOriginal && <button type="button" className="link-button" onClick={() => setFields({ name: original.name, price: String(original.price), description: original.description })}>Fill in the original</button>}
      </div>
    </form>
  );
}

function StaffMenu({ token, onSignedOut, notify }) {
  const { status, data, error, reload } = useLiveData('/api/staff/dishes', token, onSignedOut, 'menu');
  const [saving, setSaving] = useState('');
  const [editing, setEditing] = useState('');

  // Answers with an error message, or nothing when it worked.
  const save = async (dish, body, message = `${body.name} is saved`) => {
    setSaving(dish.id);
    try {
      await api(`/api/staff/dishes/${encodeURIComponent(dish.id)}`, { method: 'PATCH', token, body });
      notify(message);
      await reload();
      return '';
    } catch (failure) {
      if (failure.status === 401) onSignedOut(failure.message);
      return failure.message;
    } finally {
      setSaving('');
    }
  };
  const toggle = async (dish) => {
    const failure = await save(dish, { available: !dish.available }, `${dish.name} is ${dish.available ? 'sold out' : 'back on the menu'}`);
    if (failure) notify(failure, 'error');
  };

  if (status !== 'ready') return <LoadState status={status} error={error} reload={reload} />;
  return (
    <>
      <p className="muted">{data.dishes.filter((dish) => dish.available).length} of {plural(data.dishes.length, 'dish', 'dishes')} on the menu. Customers do not see sold-out dishes.</p>
      <ul className="staff-dishes">
        {data.dishes.map((dish) => (
          <li key={dish.id}>
            <div className="staff-dish">
              <FoodImage id={dish.image} width={120} alt="" />
              <span><strong>{dish.name}</strong><small>{dish.restaurant} · {money(dish.price)}</small></span>
              <button type="button" className="quiet-button" onClick={() => setEditing(editing === dish.id ? '' : dish.id)} aria-expanded={editing === dish.id} aria-label={`Edit ${dish.name}`}><Icon name="pencil" size={16} />Edit</button>
              <AvailableSwitch dish={dish} disabled={saving === dish.id} onToggle={toggle} />
            </div>
            {editing === dish.id && <DishEditor dish={dish} onSave={save} onDone={() => setEditing('')} />}
          </li>
        ))}
      </ul>
    </>
  );
}

const TABS = {
  orders: { label: 'Orders', Panel: StaffOrders },
  menu: { label: 'Menu', Panel: StaffMenu },
  shops: { label: 'Shops', Panel: StaffShops },
  report: { label: 'Sales', Panel: SalesReport },
};

export default function StaffDrawer({ token, onClose, onSignedOut, notify }) {
  const [tab, setTab] = useState('orders');
  const { Panel } = TABS[tab];
  return (
    <Dialog label="Kitchen desk" className="drawer desk" onClose={onClose}>
      <DrawerHeader title="Kitchen desk" onClose={onClose} closeLabel="Close kitchen desk" />
      <div className="drawer-body">
        <div className="segmented" role="group" aria-label="Kitchen desk sections">
          {Object.entries(TABS).map(([key, { label }]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
        </div>
        <Panel token={token} onSignedOut={onSignedOut} notify={notify} />
      </div>
    </Dialog>
  );
}
