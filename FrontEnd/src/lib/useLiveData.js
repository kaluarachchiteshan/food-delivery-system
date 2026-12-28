import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';

const REFRESH_MS = 15000;

// Loads a signed-in API path and keeps it fresh while the tab is visible.
// A failed refresh keeps the data already on screen.
export function useLiveData(path, token, onSignedOut) {
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  const latest = useRef(0);

  const load = useCallback(async () => {
    latest.current += 1;
    const request = latest.current;
    try {
      const data = await api(path, { token });
      // An older, slower answer must not replace a newer one.
      if (request === latest.current) setState({ status: 'ready', data, error: '' });
    } catch (error) {
      if (request !== latest.current) return;
      if (error.status === 401) onSignedOut(error.message);
      else setState((current) => (current.data ? current : { status: 'error', data: null, error: error.message }));
    }
  }, [path, token, onSignedOut]);

  useEffect(() => {
    load();
    const refresh = () => { if (!document.hidden) load(); };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      latest.current += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  return { ...state, reload: load };
}
