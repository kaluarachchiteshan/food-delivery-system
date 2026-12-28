import { useRef, useState } from 'react';
import { api } from '../api';
import { PAYMENT_NOTE, money } from '../lib/format';
import Dialog from './Dialog';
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
    const form = new FormData(event.currentTarget);
    const body = {
      items: items.map((item) => ({ dishId: item.id, quantity: item.quantity })),
      coupon: coupon?.code,
      delivery: Object.fromEntries(['name', 'address', 'phone', 'note'].map((field) => [field, form.get(field)])),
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

  let content;
  if (itemCount > 0 && !items.length) {
    // The saved cart is known, but the menu with names and prices is not here yet.
    content = (
      <div className="empty-cart">
        {menuStatus === 'error' ? (
          <>
            <h3>We couldn’t load your cart.</h3>
            <p>Your dishes are saved. Please try again in a moment.</p>
            <button type="button" className="primary-button" onClick={onRetryMenu}>Try again</button>
          </>
        ) : <p>Loading your cart...</p>}
      </div>
    );
  } else if (!items.length) {
    content = (
      <div className="empty-cart">
        <span aria-hidden="true">🥡</span>
        <h3>Your cart is empty.</h3>
        <p>Explore the menu to add your favorite dishes.</p>
        <button type="button" className="primary-button" onClick={onBrowse}>Explore the menu <Icon name="arrow" size={18} /></button>
      </div>
    );
  } else if (checkout) {
    content = (
      <form className="checkout-form" onSubmit={placeOrder}>
        <p className="checkout-intro">Where should we bring your order?</p>
        <label>Your name<input name="name" autoComplete="name" maxLength={80} defaultValue={user?.name || ''} placeholder="Your full name" required /></label>
        <label>Delivery address<input name="address" autoComplete="street-address" minLength={5} maxLength={200} defaultValue={user?.lastDelivery?.address || ''} placeholder="House number, street, city" required /></label>
        <label>Phone number<input name="phone" type="tel" autoComplete="tel" maxLength={25} pattern="[0-9+\(\)\s\-]{7,25}" title="7 to 15 digits, for example 077 123 4567" defaultValue={user?.lastDelivery?.phone || ''} placeholder="077 123 4567" required /></label>
        <label>Delivery note <span className="optional">(optional)</span><textarea name="note" rows="2" maxLength={300} placeholder="Gate code, leave at the door..." /></label>
        {error && <p className="auth-message is-error" role="alert">{error}</p>}
        <button className="primary-button checkout-submit" type="submit" disabled={placing}>
          {placing ? 'Placing your order...' : `Place order · ${money(totals.total)}`}
        </button>
        <p className="currency-note cart-currency-note">{PAYMENT_NOTE}</p>
        <button className="text-button back-to-bag" type="button" onClick={onBack}>← Back to cart</button>
      </form>
    );
  } else {
    content = (
      <>
        <div className="cart-items">
          {items.map((item) => (
            <div className="cart-item" key={item.id}>
              <FoodImage id={item.image} width={240} alt="" />
              <div className="cart-item-info">
                <h3>{item.name}</h3>
                <p>{item.restaurant}</p>
                <div className="cart-item-row">
                  <strong>{money(item.price * item.quantity)}</strong>
                  <Quantity item={item} onChange={onChange} />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="cart-bottom">
          <div className="free-delivery">
            <span>{totals.delivery === 0 ? 'You unlocked free delivery!' : `Add ${money(pricing.freeDeliveryAt - totals.subtotal)} more for free delivery`}</span>
            <div className="progress"><i style={{ width: `${Math.min(100, (totals.subtotal / pricing.freeDeliveryAt) * 100)}%` }} /></div>
          </div>
          <form className="coupon-entry" onSubmit={applyCoupon}>
            <input
              aria-label="Promo code"
              placeholder="Got a promo code?"
              value={code}
              maxLength={40}
              aria-invalid={Boolean(couponError)}
              onChange={(event) => { setCode(event.target.value); setCouponError(''); onCoupon(null); }}
            />
            <button type="submit">Apply</button>
          </form>
          {couponError && <div className="coupon-error" role="alert">{couponError}</div>}
          {coupon && <div className="coupon-success" role="status">{coupon.code} applied: {coupon.percentOff}% off</div>}
          <div className="totals">
            <div><span>Subtotal</span><span>{money(totals.subtotal)}</span></div>
            <div><span>Delivery</span><span>{totals.delivery === 0 ? 'Free' : money(totals.delivery)}</span></div>
            <div><span>Tax ({Math.round(pricing.taxRate * 100)}%)</span><span>{money(totals.tax)}</span></div>
            {coupon && <div><span>Discount</span><span>−{money(totals.discount)}</span></div>}
            <div className="total-line"><strong>Total</strong><strong>{money(totals.total)}</strong></div>
          </div>
          <button type="button" className="primary-button checkout-button" onClick={onCheckout}>
            {token ? 'Continue to checkout' : 'Sign in to check out'} <Icon name="arrow" size={18} />
          </button>
        </div>
      </>
    );
  }

  return (
    <Dialog label={checkout ? 'Delivery details' : 'Cart'} className="cart-drawer" onClose={onClose}>
      <div className="drawer-header">
        <h2>{checkout ? 'Delivery details' : 'Cart'} <span>({itemCount})</span></h2>
        <button type="button" className="close-button" onClick={onClose} aria-label="Close cart"><Icon name="close" size={18} /></button>
      </div>
      {content}
    </Dialog>
  );
}
