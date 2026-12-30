import { ORDER_STEPS, PAYMENT_NOTE, STATUS_LABELS, clockTime, money, plural } from '../lib/format';
import Brand from './Brand';
import FoodImage from './FoodImage';
import Icon from './Icon';
import { Rating } from './Stars';

export function Hero({ onBrowse, onSurprise, canSurprise }) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-photo"><FoodImage id="photo-1574071318508-1cdbab80d002" width={1400} alt="A wood-fired pizza with basil and melted mozzarella" fetchPriority="high" /></div>
      <div className="hero-copy page">
        <h1 id="hero-title">Good food, on its way.</h1>
        <p>Order from our favourite kitchens in one go, then follow it live from the stove to your door.</p>
        <div className="button-row">
          <button type="button" className="primary-button" onClick={onBrowse}>See the menu</button>
          <button type="button" className="ghost-button" onClick={onSurprise} disabled={!canSurprise}><Icon name="dice" />Surprise me</button>
        </div>
      </div>
    </section>
  );
}

// Shown under the header while an order is being made or delivered.
export function OrderTracker({ order, onOpen }) {
  const reached = ORDER_STEPS.indexOf(order.status);
  return (
    <button type="button" className="tracker" onClick={onOpen}>
      <span className="page">
        <span className="tracker-text">
          <strong>{STATUS_LABELS[order.status]}</strong>
          <span>Order #{order.orderNumber}, expected by {clockTime(order.dueAt)}</span>
        </span>
        <span className="tracker-steps" aria-hidden="true">{ORDER_STEPS.map((step, index) => <i key={step} className={index < reached ? 'is-done' : index === reached ? 'is-current' : ''} />)}</span>
        <span className="tracker-link">Follow <Icon name="arrow" size={17} /></span>
      </span>
    </button>
  );
}

export function Offers({ pricing, isApplied, onApply }) {
  return (
    <section className="offers page" aria-label="Offers">
      <p><Icon name="scooter" size={28} /><span><strong>Free delivery</strong> on orders from {money(pricing.freeDeliveryAt)}</span></p>
      <div className="voucher">
        <span><strong>10% off</strong> with code CRAVE10</span>
        <button type="button" onClick={onApply} disabled={isApplied}>{isApplied ? 'Applied' : 'Use it'}</button>
      </div>
    </section>
  );
}

export function Kitchens({ kitchens, selected, onChoose }) {
  return (
    <section className="kitchens page" id="kitchens" aria-labelledby="kitchens-title">
      <h2 id="kitchens-title">The kitchens</h2>
      <div className="kitchen-list">
        {kitchens.map((kitchen) => (
          <button key={kitchen.name} type="button" className="kitchen" aria-pressed={selected === kitchen.name} onClick={() => onChoose(kitchen.name)}>
            <FoodImage id={kitchen.image} width={500} alt="" loading="lazy" />
            <span className="kitchen-text">
              <strong>{kitchen.name}</strong>
              <span>{kitchen.cuisine} · {plural(kitchen.dishes.length, 'dish', 'dishes')}</span>
            </span>
            <Rating value={kitchen.rating} />
          </button>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  { icon: 'bag', title: 'Fill your cart', text: 'Mix dishes from any of our kitchens in one order.' },
  { icon: 'pin', title: 'Tell us where', text: 'Pick a saved address or type a new one.' },
  { icon: 'scooter', title: 'Follow it live', text: 'See when it is cooking, on the road and at your door.' },
];

export function HowItWorks() {
  return (
    <section className="how" id="how-it-works" aria-labelledby="how-title">
      <div className="page">
        <h2 id="how-title">From craving to doorbell</h2>
        <ol>
          {STEPS.map(({ icon, title, text }) => <li key={title}><Icon name={icon} size={30} /><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
      </div>
    </section>
  );
}

export function Footer({ onOpenCart }) {
  return (
    <footer className="site-footer">
      <div className="page">
        <Brand />
        <nav aria-label="Footer navigation">
          <a href="#menu">Menu</a>
          <a href="#kitchens">Kitchens</a>
          <a href="#how-it-works">How it works</a>
          <button type="button" onClick={onOpenCart}>Cart</button>
        </nav>
        <small>© {new Date().getFullYear()} Crave Club. {PAYMENT_NOTE}</small>
      </div>
    </footer>
  );
}
