import { Link } from '../lib/router';

export default function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Crave Club home">
      <svg className="brand-mark" viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
        <mask id="brand-bite">
          <rect width="40" height="40" fill="#fff" />
          <circle cx="31" cy="5" r="7" fill="#000" />
          <circle cx="37" cy="14" r="6" fill="#000" />
        </mask>
        <circle cx="19" cy="21" r="17" fill="currentColor" mask="url(#brand-bite)" />
      </svg>
      Crave Club
    </Link>
  );
}
