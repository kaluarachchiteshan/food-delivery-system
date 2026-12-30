import { useState } from 'react';
import { money, plural } from '../lib/format';
import { useLiveData } from '../lib/useLiveData';
import LoadState from './LoadState';

const RANGES = { 7: '7 days', 30: '30 days' };

// The API's days are calendar dates in Sri Lanka; read them as they are.
const dayLabel = (date, options) => new Date(`${date}T00:00:00Z`).toLocaleDateString([], { timeZone: 'UTC', ...options });

// A round number just above the highest day, for the top of the scale.
const niceTop = (value) => {
  if (value <= 0) return 1000;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 3, 4, 6, 8, 10].map((step) => step * size).find((step) => step >= value);
};

function RevenueChart({ days }) {
  const [active, setActive] = useState(null);
  const top = niceTop(Math.max(...days.map((day) => day.revenue)));
  const labelEvery = days.length > 10 ? 5 : 1;
  const shown = days[active];

  return (
    <figure className="chart">
      <figcaption>
        <strong>Revenue per day</strong>
        <span aria-live="polite">
          {shown
            ? `${dayLabel(shown.date, { weekday: 'short', day: 'numeric', month: 'short' })}: ${money(shown.revenue)} from ${plural(shown.orders, 'order')}`
            : 'Point at a day for its numbers'}
        </span>
      </figcaption>
      <div className="chart-plot" onMouseLeave={() => setActive(null)}>
        {[top, top / 2].map((value) => <span key={value} className="chart-line" style={{ bottom: `${(value / top) * 100}%` }}>{money(value)}</span>)}
        {days.map((day, index) => (
          <button
            key={day.date}
            type="button"
            className={`chart-day ${index === active ? 'is-active' : ''}`}
            aria-label={`${dayLabel(day.date, { day: 'numeric', month: 'long' })}: ${money(day.revenue)}, ${plural(day.orders, 'order')}`}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(index)}
          ><i style={{ height: `${(day.revenue / top) * 100}%` }} /></button>
        ))}
      </div>
      <div className="chart-days" aria-hidden="true">
        {days.map((day, index) => <span key={day.date}>{(days.length - 1 - index) % labelEvery === 0 && dayLabel(day.date, days.length > 10 ? { day: 'numeric', month: 'short' } : { weekday: 'short' })}</span>)}
      </div>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead><tr><th>Day</th><th>Orders</th><th>Revenue</th></tr></thead>
          <tbody>{days.map((day) => <tr key={day.date}><td>{dayLabel(day.date, { day: 'numeric', month: 'short' })}</td><td>{day.orders}</td><td>{money(day.revenue)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

export default function SalesReport({ token, onSignedOut }) {
  const [range, setRange] = useState(7);
  const { status, data, error, reload } = useLiveData(`/api/staff/report?days=${range}`, token, onSignedOut, 'orders');
  const today = data?.days.at(-1);

  return (
    <div className="report">
      <div className="segmented" role="group" aria-label="Period">
        {Object.entries(RANGES).map(([days, label]) => (
          <button key={days} type="button" aria-pressed={range === Number(days)} onClick={() => setRange(Number(days))}>{label}</button>
        ))}
      </div>
      {status !== 'ready' ? <LoadState status={status} error={error} reload={reload} /> : (
        <>
          <dl className="figures">
            <div><dt>Today</dt><dd>{money(today.revenue)}</dd><small>{plural(today.orders, 'order')}</small></div>
            <div><dt>Last {RANGES[range]}</dt><dd>{money(data.revenue)}</dd><small>{plural(data.orders, 'order')}</small></div>
            <div><dt>Average order</dt><dd>{money(data.averageOrder)}</dd><small>{data.cancelled} cancelled</small></div>
            <div><dt>Time to deliver</dt><dd>{data.deliveryMinutes === null ? '–' : `${data.deliveryMinutes} min`}</dd><small>on average</small></div>
          </dl>
          <RevenueChart key={range} days={data.days} />
          <section>
            <h3>Best sellers</h3>
            {data.topDishes.length ? (
              <ol className="best-sellers">
                {data.topDishes.map((dish) => <li key={dish.id}><strong>{dish.name}</strong><span>{dish.quantity} sold</span><span>{money(dish.revenue)}</span></li>)}
              </ol>
            ) : <p className="muted">Nothing sold in this period yet.</p>}
          </section>
        </>
      )}
    </div>
  );
}
