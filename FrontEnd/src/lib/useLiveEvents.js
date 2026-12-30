import { useEffect } from 'react';
import { API_BASE_URL } from '../api';

const FIRST_RETRY_MS = 2000;
const LAST_RETRY_MS = 60000;

export const EVENT_PREFIX = 'crave:';

// Listens to GET /api/events while signed in and repeats every event on the
// window ("crave:orders", "crave:menu"). The browser's own EventSource cannot
// send the sign-in token, so this reads the stream itself. When the connection
// is lost the site still refreshes on a timer (see useLiveData).
export function useLiveEvents(token) {
  useEffect(() => {
    if (!token) return undefined;
    let connection = null;
    let timer;
    let retryIn = FIRST_RETRY_MS;

    const listen = async () => {
      const abort = new AbortController();
      connection = abort;
      try {
        const response = await fetch(`${API_BASE_URL}/api/events`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: abort.signal,
        });
        // An expired sign-in is handled by the normal requests.
        if (response.status === 401) return;
        if (!response.ok) throw new Error(`Events answered ${response.status}`);
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          const events = buffer.split('\n\n');
          buffer = events.pop();
          for (const event of events) {
            const type = /^event: (\w+)/m.exec(event)?.[1];
            if (type === 'ready') retryIn = FIRST_RETRY_MS;
            else if (type) window.dispatchEvent(new Event(EVENT_PREFIX + type));
          }
        }
      } catch {
        // Offline or restarting: try again below.
      }
      if (abort.signal.aborted) return;
      timer = window.setTimeout(listen, retryIn);
      retryIn = Math.min(retryIn * 2, LAST_RETRY_MS);
    };

    const stop = () => {
      window.clearTimeout(timer);
      connection?.abort();
      connection = null;
    };

    // Without HTTP/2 a browser opens only six connections to a site, shared by
    // all its tabs. Tabs in the background give theirs back.
    const followVisibility = () => {
      stop();
      if (!document.hidden) listen();
    };

    followVisibility();
    document.addEventListener('visibilitychange', followVisibility);
    return () => {
      document.removeEventListener('visibilitychange', followVisibility);
      stop();
    };
  }, [token]);
}
