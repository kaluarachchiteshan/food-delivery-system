import { useSyncExternalStore } from 'react';

// The site has two pages, so a few lines do instead of a routing package.
// Nginx (and Vite) answer every address with index.html.
const CHANGED = 'crave:navigate';

const subscribe = (onChange) => {
  window.addEventListener('popstate', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(CHANGED, onChange);
  };
};

// eslint-disable-next-line react-refresh/only-export-components
export const usePath = () => useSyncExternalStore(subscribe, () => window.location.pathname);

// eslint-disable-next-line react-refresh/only-export-components
export const navigate = (path) => {
  if (path !== window.location.pathname) {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new Event(CHANGED));
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
};

export function Link({ to, onClick, ...props }) {
  const follow = (event) => {
    onClick?.(event);
    // Leave "open in a new tab" and similar to the browser.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  };
  return <a href={to} onClick={follow} {...props} />;
}
