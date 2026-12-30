import { useState } from 'react';
import { api } from '../api';
import ConfirmButton from './ConfirmButton';
import Dialog from './Dialog';
import DrawerHeader from './DrawerHeader';
import Icon from './Icon';

const MAX_ADDRESSES = 5; // the server's limit

// Sends one form to the API and keeps its message next to it.
function useForm(send, onSignedOut) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    try {
      await send(Object.fromEntries(new FormData(form)));
      form.reset();
    } catch (failure) {
      if (failure.status === 401) return onSignedOut(failure.message);
      setError(failure.message);
    }
    setBusy(false);
    return undefined;
  };
  return { error, busy, submit };
}

const FormError = ({ message }) => (message ? <p className="form-error" role="alert">{message}</p> : null);

export default function AccountDrawer({ user, token, onClose, onUser, onToken, onSignedOut, notify }) {
  const [adding, setAdding] = useState(false);

  const profile = useForm(async ({ name }) => {
    const data = await api('/api/account', { method: 'PATCH', token, body: { name } });
    onUser(data.user);
    notify('Your name is saved');
  }, onSignedOut);

  const address = useForm(async (body) => {
    const data = await api('/api/account/addresses', { method: 'POST', token, body });
    onUser(data.user);
    setAdding(false);
    notify(`${body.label.trim()} is saved`);
  }, onSignedOut);

  const password = useForm(async (body) => {
    const data = await api('/api/account/password', { method: 'POST', token, body });
    onToken(data.token);
    notify('Password changed. Other devices are signed out.');
  }, onSignedOut);

  const remove = async (saved) => {
    try {
      const data = await api(`/api/account/addresses/${saved.id}`, { method: 'DELETE', token });
      onUser(data.user);
    } catch (failure) {
      if (failure.status === 401) onSignedOut(failure.message);
      else notify(failure.message, 'error');
    }
  };

  const addresses = user.addresses ?? [];
  return (
    <Dialog label="Your account" className="drawer" onClose={onClose}>
      <DrawerHeader title="Your account" onClose={onClose} closeLabel="Close account" />
      <div className="drawer-body account">
        <section>
          <h3>Profile</h3>
          <form className="form" onSubmit={profile.submit}>
            <label>Name<input key={user.name} name="name" autoComplete="name" maxLength={80} defaultValue={user.name} required /></label>
            <p className="muted small">Signed in as {user.email}</p>
            <FormError message={profile.error} />
            <button type="submit" className="quiet-button" disabled={profile.busy}>Save name</button>
          </form>
        </section>

        <section>
          <h3>Saved addresses</h3>
          {addresses.length ? (
            <ul className="address-list">
              {addresses.map((saved) => (
                <li key={saved.id}>
                  <Icon name="pin" size={19} />
                  <span><strong>{saved.label}</strong><small>{saved.address}<br />{saved.phone}</small></span>
                  <ConfirmButton question={`Remove ${saved.label}?`} confirmLabel="Remove" onConfirm={() => remove(saved)}>Remove</ConfirmButton>
                </li>
              ))}
            </ul>
          ) : !adding && <p className="muted">Save the places you order to, and pick one at checkout.</p>}
          {adding ? (
            <form className="form" onSubmit={address.submit}>
              <label>Name of this place<input name="label" maxLength={30} placeholder="Home" autoFocus required /></label>
              <label>Address<input name="address" autoComplete="street-address" minLength={5} maxLength={200} placeholder="House number, street, city" required /></label>
              <label>Phone number<input name="phone" type="tel" autoComplete="tel" maxLength={25} placeholder="077 123 4567" required /></label>
              <FormError message={address.error} />
              <div className="button-row">
                <button type="submit" className="primary-button is-small" disabled={address.busy}>Save address</button>
                <button type="button" className="quiet-button" onClick={() => setAdding(false)}>Cancel</button>
              </div>
            </form>
          ) : addresses.length < MAX_ADDRESSES && (
            <button type="button" className="quiet-button" onClick={() => setAdding(true)}><Icon name="plus" size={16} />Add an address</button>
          )}
        </section>

        <section>
          <h3>Password</h3>
          <form className="form" onSubmit={password.submit}>
            <input type="text" name="username" autoComplete="username" defaultValue={user.email} hidden readOnly />
            <label>Current password<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
            <label>New password<input name="newPassword" type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required /></label>
            <FormError message={password.error} />
            <button type="submit" className="quiet-button" disabled={password.busy}>Change password</button>
          </form>
        </section>
      </div>
    </Dialog>
  );
}
