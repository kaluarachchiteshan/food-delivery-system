import { MAX_QUANTITY } from '../lib/cart';
import Icon from './Icon';

export default function Quantity({ item, onChange }) {
  return (
    <div className="quantity">
      <button type="button" onClick={() => onChange(item.id, -1)} aria-label={`Remove one ${item.name}`}><Icon name="minus" size={16} /></button>
      <span aria-live="polite">{item.quantity}</span>
      <button
        type="button"
        onClick={() => onChange(item.id, 1)}
        disabled={item.quantity >= MAX_QUANTITY}
        aria-label={`Add one ${item.name}`}
      ><Icon name="plus" size={16} /></button>
    </div>
  );
}
