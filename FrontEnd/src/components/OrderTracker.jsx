import { ORDER_STEPS, STATUS_LABELS, clockTime } from '../lib/format';
import Icon from './Icon';

// Shown under the header while an order is being made or delivered.
export default function OrderTracker({ order, onOpen }) {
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
