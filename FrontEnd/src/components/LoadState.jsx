export default function LoadState({ status, error, reload }) {
  if (status === 'loading') return <p className="muted">Loading...</p>;
  if (status !== 'error') return null;
  return (
    <div className="empty" role="alert">
      <p>{error}</p>
      <button type="button" className="primary-button" onClick={reload}>Try again</button>
    </div>
  );
}
