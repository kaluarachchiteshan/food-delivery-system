import { useState } from 'react';
import { api } from '../api';
import { STATUS_LABELS, clockTime, dateTime, money, plural } from '../lib/format';
import { shrinkPhoto } from '../lib/photo';
import { useLiveData } from '../lib/useLiveData';
import AvailableSwitch from './AvailableSwitch';
import ConfirmButton from './ConfirmButton';
import Dialog from './Dialog';
import DrawerHeader from './DrawerHeader';
import FoodImage from './FoodImage';
import Icon from './Icon';
import LoadState from './LoadState';

const NEXT_LABELS = { preparing: 'Start preparing', ready: 'Ready to collect' };
const PART_LABELS = { waiting: 'New', preparing: 'Preparing', ready: 'Ready' };

function ShopForm({ shop, token, onSaved, onSignedOut }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      await api('/api/shop', { method: 'POST', token, body });
      await onSaved();
    } catch (failure) {
      if (failure.status === 401) return onSignedOut(failure.message);
      setError(failure.message);
    }
    setBusy(false);
    return undefined;
  };

  return (
    <form className="form" onSubmit={submit}>
      <label>Shop name<input name="name" defaultValue={shop?.name} minLength={2} maxLength={60} placeholder="Amma’s Kitchen" required /></label>
      <label>Shop address<input name="address" defaultValue={shop?.address} minLength={5} maxLength={200} autoComplete="street-address" placeholder="Number, street, city" required /></label>
      <label>Phone number<input name="phone" type="tel" defaultValue={shop?.phone} maxLength={25} autoComplete="tel" placeholder="077 123 4567" required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="primary-button" disabled={busy}>{shop ? 'Send again' : 'Register shop'}</button>
    </form>
  );
}

function ShopTicket({ order, onMove }) {
  const [busy, setBusy] = useState(false);
  const move = async () => {
    setBusy(true);
    await onMove(order);
    setBusy(false);
  };
  return (
    <li className="ticket">
      <div className="ticket-top"><strong>#{order.orderNumber}</strong><span>{clockTime(order.createdAt)}, due {clockTime(order.dueAt)}</span></div>
      <ul className="ticket-items">
        {order.items.map((item) => <li key={item.dish}><b>{item.quantity}×</b><span>{item.name}</span></li>)}
      </ul>
      <p className="ticket-to">For {order.customer}</p>
      <p className="ticket-total">{money(order.total)}</p>
      {order.nextStatus
        ? <button type="button" className="primary-button is-small" onClick={move} disabled={busy}>{NEXT_LABELS[order.nextStatus]}</button>
        : <p className="muted small">{order.status === 'on_the_way' ? 'On the way to the customer.' : 'Waiting for the rider.'}</p>}
    </li>
  );
}

function ShopOrders({ token, onSignedOut, notify }) {
  const { status, data, error, reload } = useLiveData('/api/shop/orders', token, onSignedOut, 'orders');

  const move = async (order) => {
    try {
      await api(`/api/shop/orders/${order.id}`, { method: 'PATCH', token, body: { status: order.nextStatus } });
      notify(`#${order.orderNumber}: ${PART_LABELS[order.nextStatus].toLowerCase()}`);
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
        {Object.entries(PART_LABELS).map(([step, title]) => {
          const orders = data.active.filter((order) => order.shopStatus === step);
          return (
            <section key={step}>
              <h3>{title} <span>{orders.length}</span></h3>
              {orders.length
                ? <ol>{orders.map((order) => <ShopTicket key={order.id} order={order} onMove={move} />)}</ol>
                : <p className="muted small">{step === 'waiting' ? 'New orders appear here by themselves.' : 'Nothing here.'}</p>}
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

// Adds a dish, or changes `dish`. onSave answers with an error message, or nothing.
function ShopDishForm({ dish, categories, times, onSave, onCancel }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const { photo, price, ...fields } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    const failure = await onSave({ ...fields, price: Number(price) }, photo?.size ? photo : null);
    if (failure) {
      setError(failure);
      setBusy(false);
    }
  };

  return (
    <form className={`form dish-editor ${dish ? '' : 'is-new'}`} onSubmit={submit}>
      <label>Name<input name="name" defaultValue={dish?.name} maxLength={60} required /></label>
      <label>Price in rupees<input name="price" type="number" defaultValue={dish?.price} min="1" max="100000" step="1" required /></label>
      <label>Category
        <select name="category" defaultValue={dish?.category ?? categories[0]}>{categories.map((name) => <option key={name}>{name}</option>)}</select>
      </label>
      <label>Ready in
        <select name="time" defaultValue={dish?.time ?? '20–30 min'}>{times.map((time) => <option key={time}>{time}</option>)}</select>
      </label>
      <label className="is-full">Description<textarea name="description" defaultValue={dish?.description} rows="2" maxLength={200} required /></label>
      <label className="is-full">{dish?.image ? 'New photo (optional)' : 'Photo'}<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required={!dish} /></label>
      {error && <p className="form-error is-full" role="alert">{error}</p>}
      <div className="button-row is-full">
        <button type="submit" className="primary-button is-small" disabled={busy}>{dish ? 'Save dish' : 'Post dish'}</button>
        <button type="button" className="quiet-button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function ShopMenu({ token, categories, times, onSignedOut, notify }) {
  const { status, data, error, reload } = useLiveData('/api/shop/dishes', token, onSignedOut, 'menu');
  const [busyId, setBusyId] = useState('');
  // '' for none, 'new', or the id of a dish.
  const [editing, setEditing] = useState('');

  const attempt = async (action) => {
    try {
      await action();
      return '';
    } catch (failure) {
      if (failure.status === 401) onSignedOut(failure.message);
      return failure.message;
    }
  };

  const save = (dish) => (fields, file) => attempt(async () => {
    // Read the photo first: a file we cannot use must not leave a dish without one.
    const photo = file && await shrinkPhoto(file);
    const path = '/api/shop/dishes';
    const saved = dish
      ? await api(`${path}/${encodeURIComponent(dish.id)}`, { method: 'PATCH', token, body: fields })
      : await api(path, { method: 'POST', token, body: fields });
    let photoError = '';
    if (photo) {
      photoError = await attempt(() => api(`${path}/${encodeURIComponent(saved.dish.id)}/photo`, { method: 'PUT', token, body: photo }));
    }
    await reload();
    // The dish itself is saved by now, so sending this form again would add it twice.
    setEditing('');
    if (photoError) notify(`${fields.name} is saved without the photo. ${photoError}`, 'error');
    else notify(dish ? `${fields.name} is saved` : `${fields.name} is on the menu`);
  });

  const change = async (dish, options, message) => {
    setBusyId(dish.id);
    const failure = await attempt(async () => {
      await api(`/api/shop/dishes/${encodeURIComponent(dish.id)}`, { token, ...options });
      await reload();
    });
    setBusyId('');
    notify(failure || message, failure ? 'error' : 'success');
  };
  const toggle = (dish) => change(
    dish,
    { method: 'PATCH', body: { available: !dish.available } },
    `${dish.name} is ${dish.available ? 'sold out' : 'back on the menu'}`,
  );
  const remove = (dish) => change(dish, { method: 'DELETE' }, `${dish.name} is deleted`);

  if (status !== 'ready') return <LoadState status={status} error={error} reload={reload} />;
  const close = () => setEditing('');
  return (
    <>
      {editing === 'new'
        ? <ShopDishForm categories={categories} times={times} onSave={save(null)} onCancel={close} />
        : <button type="button" className="primary-button is-small" onClick={() => setEditing('new')}><Icon name="plus" size={17} />Add a dish</button>}
      {data.dishes.length === 0 && editing !== 'new' && <p className="muted">Your menu is empty. Customers see your shop once it has a dish.</p>}
      <ul className="staff-dishes">
        {data.dishes.map((dish) => (
          <li key={dish.id}>
            <div className="staff-dish is-own">
              <FoodImage key={dish.image} id={dish.image} width={120} alt="" />
              <span><strong>{dish.name}</strong><small>{dish.category} · {money(dish.price)}</small></span>
              <button type="button" className="quiet-button" onClick={() => setEditing(editing === dish.id ? '' : dish.id)} aria-expanded={editing === dish.id} aria-label={`Edit ${dish.name}`}><Icon name="pencil" size={16} />Edit</button>
              <ConfirmButton question={`Delete ${dish.name}?`} confirmLabel="Delete" onConfirm={() => remove(dish)} disabled={busyId === dish.id}>Delete</ConfirmButton>
              <AvailableSwitch dish={dish} disabled={busyId === dish.id} onToggle={toggle} />
            </div>
            {editing === dish.id && <ShopDishForm dish={dish} categories={categories} times={times} onSave={save(dish)} onCancel={close} />}
          </li>
        ))}
      </ul>
    </>
  );
}

const TABS = {
  menu: { label: 'Menu', Panel: ShopMenu },
  orders: { label: 'Orders', Panel: ShopOrders },
};

function OpenShop(props) {
  const [tab, setTab] = useState('menu');
  const { Panel } = TABS[tab];
  return (
    <>
      <div className="segmented" role="group" aria-label="Shop sections">
        {Object.entries(TABS).map(([key, { label }]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
      </div>
      <Panel {...props} />
    </>
  );
}

export default function ShopDrawer({ token, onClose, onSignedOut, notify }) {
  const { status, data, error, reload } = useLiveData('/api/shop', token, onSignedOut, 'shops');
  const shop = data?.shop;
  const isOpen = shop?.status === 'approved';
  const form = <ShopForm shop={shop} token={token} onSaved={reload} onSignedOut={onSignedOut} />;

  return (
    <Dialog label="Your shop" className={`drawer ${isOpen ? 'desk' : 'shop-drawer'}`} onClose={onClose}>
      <DrawerHeader title={isOpen ? shop.name : 'Your shop'} onClose={onClose} closeLabel="Close your shop" />
      <div className="drawer-body">
        {status !== 'ready' && <LoadState status={status} error={error} reload={reload} />}
        {status === 'ready' && !shop && (
          <>
            <p>Sell your food on Crave Club. We check every new shop first. Once yours is approved, you can post dishes and receive orders here.</p>
            {form}
          </>
        )}
        {shop?.status === 'pending' && (
          <div className="empty">
            <span className="empty-plate"><Icon name="clock" size={44} /></span>
            <h3>We’re checking {shop.name}</h3>
            <p>You can post dishes here as soon as it is approved.</p>
          </div>
        )}
        {shop?.status === 'rejected' && (
          <>
            <p className="form-error" role="status"><strong>{shop.name} is not approved.</strong> {shop.reason}</p>
            <p>Correct the details and send them again.</p>
            {form}
          </>
        )}
        {isOpen && <OpenShop token={token} categories={data.categories} times={data.times} onSignedOut={onSignedOut} notify={notify} />}
      </div>
    </Dialog>
  );
}
