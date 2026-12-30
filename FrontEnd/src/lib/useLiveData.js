import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { EVENT_PREFIX } from './useLiveEvents';

const REFRESH_MS = 30000;
const LOADING = { status: 'loading', data: null, error: '' };

// Loads a signed-in API path and keeps it fresh: when the server says that
// `event` happened, and on a timer while the tab is visible. A failed refresh
// keeps the data already on screen. Without a token it waits.
export function useLiveData(path, token, onSignedOut, event) {
  const key = `${token} ${path}`;
  const [state, setState] = useState({ ...LOADING, key });
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!token) return;
    latest.current += 1;
    const request = latest.current;
    try {
      const data = await api(path, { token });
      // An older, slower answer must not replace a newer one.
      if (request === latest.current) setState({ status: 'ready', data, error: '', key });
    } catch (error) {
      if (request !== latest.current) return;
      if (error.status === 401) onSignedOut(error.message);
      else setState((current) => (current.data && current.key === key ? current : { status: 'error', data: null, error: error.message, key }));
    }
  }, [path, token, key, onSignedOut]);

  useEffect(() => {
    load();
    const refresh = () => { if (!document.hidden) load(); };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    if (event) window.addEventListener(EVENT_PREFIX + event, load);
    return () => {
      latest.current += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      if (event) window.removeEventListener(EVENT_PREFIX + event, load);
    };
  }, [load, event]);

  // Never show one account's data to the next one.
  const { status, data, error } = state.key === key ? state : LOADING;
  return { status, data, error, reload: load };
}
