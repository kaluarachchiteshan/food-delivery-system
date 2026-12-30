import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

// A titled row that scrolls sideways, with arrows where there is a mouse.
export default function Shelf({ title, children }) {
  const row = useRef(null);
  const [ends, setEnds] = useState({ start: true, end: true });

  useEffect(() => {
    const element = row.current;
    const update = () => setEnds({
      start: element.scrollLeft < 8,
      end: element.scrollLeft + element.clientWidth > element.scrollWidth - 8,
    });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, []);

  const move = (direction) => row.current.scrollBy({ left: direction * row.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className="shelf">
      <div className="section-head">
        <h2>{title}</h2>
        {!(ends.start && ends.end) && (
          <div className="shelf-arrows">
            <button type="button" className="round-button" disabled={ends.start} onClick={() => move(-1)} aria-label={`${title}: back`}><Icon name="back" size={18} /></button>
            <button type="button" className="round-button" disabled={ends.end} onClick={() => move(1)} aria-label={`${title}: more`}><Icon name="arrow" size={18} /></button>
          </div>
        )}
      </div>
      <div className="shelf-row" ref={row}>{children}</div>
    </section>
  );
}
