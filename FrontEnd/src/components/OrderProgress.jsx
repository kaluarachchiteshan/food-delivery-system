import { ORDER_STEPS, STATUS_LABELS, clockTime } from '../lib/format';
import Icon from './Icon';

const STEP_ICONS = { placed: 'receipt', preparing: 'pot', on_the_way: 'scooter', delivered: 'check' };

export default function OrderProgress({ order }) {
  const reached = ORDER_STEPS.indexOf(order.status);
  const times = Object.fromEntries(order.statusHistory.map(({ status, at }) => [status, at]));
  return (
    <ol className="progress-steps" aria-label={`Status: ${STATUS_LABELS[order.status]}`}>
      {ORDER_STEPS.map((step, index) => (
        <li
          key={step}
          className={index < reached ? 'is-done' : index === reached ? 'is-done is-current' : ''}
          aria-current={index === reached ? 'step' : undefined}
        >
          <i><Icon name={STEP_ICONS[step]} size={17} /></i>
          <span>{STATUS_LABELS[step]}</span>
          {times[step] && <small>{clockTime(times[step])}</small>}
        </li>
      ))}
    </ol>
  );
}
