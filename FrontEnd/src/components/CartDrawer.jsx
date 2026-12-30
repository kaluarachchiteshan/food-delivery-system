import { useRef, useState } from 'react';
import { api } from '../api';
import { PAYMENT_NOTE, money } from '../lib/format';
import Dialog from './Dialog';
import DrawerHeader from './DrawerHeader';
import FoodImage from './FoodImage';
import Icon from './Icon';
import Quantity from './Quantity';

const newRequestId = () => window.crypto?.randomUUID?.()
  ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export default function CartDrawer({
  items, itemCount, totals, pricing, menuStatus, coupon, user, token, checkout,
  onCheckout, onBack, onClose, onBrowse, onChange, onRetryMenu, onCoupon, onOrdered, onSignedOut, onDishesChanged,
}) {
  const [code, setCode] = useState(coupon?.code ?? '');
  const [couponError, setCouponError] = useState('');
  const [error, setError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [delivery, setDelivery] = useState({
    name: user?.name || '',
    address: user?.lastDelivery?.address || '',
    phone: user?.lastDelivery?.phone || '',
    note: '',
  });
  const field = (name) => ({
    name,
    value: delivery[name],
    onChange: (event) => setDelivery((current) => ({ ...current, [name]: event.target.value })),
  });
  const lastRequest = useRef({ content: '', id: '' });

  const applyCoupon = async (event) => {
    event.preventDefault();
    if (!code.trim()) return;
    setCouponError('');
    try {
      onCoupon(await api(`/api/coupons/${encodeURIComponent(code.trim())}`));
    } catch (failure) {
      onCoupon(null);
      setCouponError(failure.message);
    }
  };

  const placeOrder = async (event) => {
    event.preventDefault();
    if (!items.length || placing) return;
    const body = {
      items: items.map((item) => ({ dishId: item.id, quantity: item.quantity })),
      coupon: coupon?.code,
      delivery,
    };
    // Sending the same order again (after a lost connection) reuses its id, so
    // the server can tell a retry from a second order.
    const content = JSON.stringify(body);
    if (lastRequest.current.content !== content) lastRequest.current = { content, id: newRequestId() };

    setPlacing(true);
    setError('');
    try {
      const data = await api('/api/orders', { method: 'POST', token, body: { ...body, requestId: lastRequest.current.id } });
      onOrdered(data.order);
    } catch (failure) {
      setPlacing(false);
      if (failure.status === 401) {
        onSignedOut(failure.message);
      } else {
        setError(failure.message);
        if (failure.status === 409) onDishesChanged();
      }
    }
  };

  const costs = (
    <div className="totals">
      <div><span>Subtotal</span><span>{money(totals.subtotal)}</span></div>
      <div><span>Delivery</span><span>{totals.delivery === 0 ? 'Free' : money(totals.delivery)}</span></div>
      <div><span>Tax ({Math.round(pricing.taxRate * 100)}%)</span><span>{money(totals.tax)}</span></div>
      {coupon && <div><span>Discount ({coupon.code})</span><span>−{money(totals.discount)}</span></div>}
      <div className="total-line"><span>Total</span><strong>{money(totals.total)}</strong></div>
    </div>
  );

  let content;
  if (itemCount > 0 && !items.length) {
    // The saved cart is known, but the menu with names and prices is not here yet.
    content = menuStatus === 'error' ? (
      <div className="empty" role="alert">
        <h3>We couldn’t load your cart</h3>
        <p>Your dishes are saved. Please try again in a moment.</p>
        <button type="button" className="primary-button" onClick={onRetryMenu}>Try again</button>
      </div>
    ) : <p className="muted">Loading your cart...</p>;
  } else if (!items.length) {
    content = (
      <div className="empty">
        <span className="empty-plate"><Icon name="bag" size={38} /></span>
        <h3>Your cart is empty</h3>
        <p>Add a dish from the menu and it will wait for you here.</p>
        <button type="button" className="primary-button" onClick={onBrowse}>See the menu</button>
      </div>
    );
  } else if (checkout) {
    const saved = user?.addresses ?? [];
    content = (
      <form className="form checkout" onSubmit={placeOrder}>
        <button className="link-button" type="button" onClick={onBack}><Icon name="back" size={17} />Back to cart</button>
        {saved.length > 0 && (
          <div className="address-picks" role="group" aria-label="Saved addresses">
            {saved.map((place) => (
              <button
                key={place.id}
                type="button"
                aria-pressed={delivery.address === place.address && delivery.phone === place.phone}
                onClick={() => setDelivery((current) => ({ ...current, address: place.address, phone: place.phone }))}
              ><Icon name="pin" size={16} />{place.label}</button>
            ))}
          </div>
        )}
        <label>Your name<input {...field('name')} autoComplete="name" maxLength={80} placeholder="Your full name" required /></label>
        <label>Delivery address<input {...field('address')} autoComplete="street-address" minLength={5} maxLength={200} placeholder="House number, street, city" required /></label>
        <label>Phone number<input {...field('phone')} type="tel" autoComplete="tel" maxLength={25} pattern="[0-9+\(\)\s\-]{7,25}" title="7 to 15 digits, for example 077 123 4567" placeholder="077 123 4567" required /></label>
        <label><span>Delivery note <span className="muted">(optional)</span></span><textarea {...field('note')} rows="2" maxLength={300} placeholder="Gate code, leave at the door..." /></label>
        {costs}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button is-wide" type="submit" disabled={placing}>
          {placing ? 'Placing your order...' : `Place order · ${money(totals.total)}`}
        </button>
        <p className="muted small centered-text">{PAYMENT_NOTE}</p>
      </form>
    );
  } else {
    content = (
      <>
        <ul className="cart-items">
          {items.map((item) => (
            <li key={item.id}>
              <FoodImage id={item.image} width={240} alt="" />
              <div>
                <h3>{item.name}</h3>
                <p className="muted small">{item.restaurant}</p>
                <div className="cart-row">
                  <Quantity item={item} onChange={onChange} />
                  <strong>{money(item.price * item.quantity)}</strong>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="cart-bottom">
          <div className="free-delivery">
            <span>{totals.delivery === 0 ? 'Delivery is free for this order' : `${money(pricing.freeDeliveryAt - totals.subtotal)} more for free delivery`}</span>
            <div className="meter"><i style={{ width: `${Math.min(100, (totals.subtotal / pricing.freeDeliveryAt) * 100)}%` }} /></div>
          </div>
          <form className="coupon" onSubmit={applyCoupon}>
            <input
              aria-label="Promo code"
              placeholder="Promo code"
              value={code}
              maxLength={40}
              aria-invalid={Boolean(couponError)}
              onChange={(event) => { setCode(event.target.value); setCouponError(''); onCoupon(null); }}
            />
            <button type="submit">Apply</button>
          </form>
          {couponError && <p className="form-error" role="alert">{couponError}</p>}
          {coupon && <p className="form-success" role="status">{coupon.code} takes {coupon.percentOff}% off</p>}
          {costs}
          <button type="button" className="primary-button is-wide" onClick={onCheckout}>
            {token ? 'Go to checkout' : 'Sign in to check out'} <Icon name="arrow" size={18} />
          </button>
        </div>
      </>
    );
  }

  const title = checkout ? 'Delivery details' : 'Cart';
  return (
    <Dialog label={title} className="drawer" onClose={onClose}>
      <DrawerHeader title={title} onClose={onClose} closeLabel="Close cart" />
      <div className="drawer-body">{content}</div>
    </Dialog>
  );
}
