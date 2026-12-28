import { MAX_QUANTITY } from '../lib/cart';

export default function Quantity({ item, onChange }) {
  return (
    <div className="quantity-control">
      <button type="button" onClick={() => onChange(item.id, -1)} aria-label={`Remove one ${item.name}`}>−</button>
      <span aria-live="polite">{item.quantity}</span>
      <button
        type="button"
        onClick={() => onChange(item.id, 1)}
        disabled={item.quantity >= MAX_QUANTITY}
        aria-label={`Add one ${item.name}`}
      >+</button>
    </div>
  );
}
