// The page while the menu is loading, or when it could not be loaded.
export default function MenuState({ menu, onRetry }) {
  if (menu.status === 'error') {
    return (
      <div className="empty" role="alert">
        <h3>The menu didn’t load</h3>
        <p>{menu.error}</p>
        <button type="button" className="primary-button" onClick={onRetry}>Try again</button>
      </div>
    );
  }
  return (
    <div className="kitchen-grid" aria-busy="true" aria-label="Loading the menu">
      {Array.from({ length: 6 }, (_, index) => <div className="skeleton" key={index}><i /><b /><b /></div>)}
    </div>
  );
}
