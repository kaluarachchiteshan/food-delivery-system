import { useEffect, useRef, useState } from 'react';

// A small menu that closes on Escape or a click elsewhere.
export function usePopover() {
  const [isOpen, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOutside = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const closeOnEscape = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  // Runs an item's action and closes the menu.
  const choose = (action) => () => { setOpen(false); action(); };
  return { ref, isOpen, toggle: () => setOpen((open) => !open), choose };
}
