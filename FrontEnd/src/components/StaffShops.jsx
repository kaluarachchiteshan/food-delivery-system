import { useState } from 'react';
import { api } from '../api';
import { shortDate } from '../lib/format';
import { useLiveData } from '../lib/useLiveData';
import LoadState from './LoadState';

const LABELS = { pending: 'Waiting for approval', approved: 'Approved', rejected: 'Not approved' };

function ShopEntry({ shop, onDecide }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const decide = async (body) => {
    setBusy(true);
    await onDecide(shop, body);
    setBusy(false);
    setAsking(false);
  };
  const reject = (event) => {
    event.preventDefault();
    decide({ status: 'rejected', reason: new FormData(event.currentTarget).get('reason') });
  };

  return (
    <li className="shop-entry">
      <div>
        <strong>{shop.name}</strong>
        <small>{shop.address} · <a href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`}>{shop.phone}</a></small>
        <small>{shop.owner.name}, {shop.owner.email} · {shortDate(shop.createdAt)}</small>
        {shop.reason && <small>Reason: {shop.reason}</small>}
      </div>
      <span className={`status shop-${shop.status}`}>{LABELS[shop.status]}</span>
      {asking ? (
        <form className="form" onSubmit={reject}>
          <label>Reason, shown to the owner<input name="reason" maxLength={300} autoFocus required /></label>
          <div className="button-row">
            <button type="submit" className="quiet-button is-danger" disabled={busy}>{shop.status === 'approved' ? 'Take off the menu' : 'Reject'}</button>
            <button type="button" className="quiet-button" onClick={() => setAsking(false)}>Keep it</button>
          </div>
        </form>
      ) : (
        <div className="button-row">
          {shop.status !== 'approved' && <button type="button" className="primary-button is-small" onClick={() => decide({ status: 'approved' })} disabled={busy}>Approve</button>}
          {shop.status !== 'rejected' && <button type="button" className="quiet-button" onClick={() => setAsking(true)} disabled={busy}>{shop.status === 'approved' ? 'Suspend' : 'Reject'}</button>}
        </div>
      )}
    </li>
  );
}

export default function StaffShops({ token, onSignedOut, notify }) {
  const { status, data, error, reload } = useLiveData('/api/staff/shops', token, onSignedOut, 'shops');

  const decide = async (shop, body) => {
    try {
      await api(`/api/staff/shops/${shop.id}`, { method: 'PATCH', token, body });
      notify(`${shop.name} is ${body.status === 'approved' ? 'approved' : 'not approved'}`);
    } catch (failure) {
      if (failure.status === 401) return onSignedOut(failure.message);
      notify(failure.message, 'error');
    }
    return reload();
  };

  if (status !== 'ready') return <LoadState status={status} error={error} reload={reload} />;
  if (!data.shops.length) return <p className="muted">No shop has registered yet. New ones appear here by themselves.</p>;
  return <ul className="shop-list">{data.shops.map((shop) => <ShopEntry key={shop.id} shop={shop} onDecide={decide} />)}</ul>;
}
