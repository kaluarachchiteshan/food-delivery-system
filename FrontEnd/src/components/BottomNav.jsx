import Icon from './Icon';

// The app's main places, within reach of a thumb. Phones only (see App.css).
export default function BottomNav({ isHome, hasOrder, onHome, onSearch, onOrders, onAccount }) {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <button type="button" aria-current={isHome ? 'page' : undefined} onClick={onHome}><Icon name="home" size={23} />Home</button>
      <button type="button" onClick={onSearch}><Icon name="search" size={23} />Search</button>
      <button type="button" className={hasOrder ? 'has-dot' : ''} onClick={onOrders}><Icon name="receipt" size={23} />Orders</button>
      <button type="button" onClick={onAccount}><Icon name="user" size={23} />Account</button>
    </nav>
  );
}
