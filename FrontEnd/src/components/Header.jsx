import { useEffect, useRef, useState } from 'react';
import { firstName, plural } from '../lib/format';
import Brand from './Brand';
import Icon from './Icon';

export default function Header({ user, itemCount, isDark, onToggleTheme, onSignIn, onSignOut, onOpen }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const closeOutside = (event) => { if (!menu.current?.contains(event.target)) setMenuOpen(false); };
    const closeOnEscape = (event) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  const choose = (action) => () => { setMenuOpen(false); action(); };

  return (
    <header className="site-header">
      <div className="header-inner page">
        <Brand />
        <nav className="header-links" aria-label="Main navigation">
          <a href="#menu">Menu</a>
          <a href="#kitchens">Kitchens</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <div className="header-actions">
          <button type="button" className="header-icon" onClick={onToggleTheme} aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
            <Icon name={isDark ? 'sun' : 'moon'} />
          </button>
          {user ? (
            <div className="user-menu" ref={menu}>
              <button type="button" className="header-button" onClick={() => setMenuOpen((open) => !open)} aria-label={`Account: ${user.name}`} aria-expanded={menuOpen}>
                <Icon name="user" /><span className="hide-small">{firstName(user.name)}</span>
              </button>
              {menuOpen && (
                <div className="user-dropdown">
                  <p><strong>{user.name}</strong><small>{user.email}</small></p>
                  <button type="button" onClick={choose(() => onOpen('orders'))}><Icon name="receipt" size={18} />Your orders</button>
                  <button type="button" onClick={choose(() => onOpen('account'))}><Icon name="user" size={18} />Your account</button>
                  {user.role === 'staff' && <button type="button" onClick={choose(() => onOpen('staff'))}><Icon name="pot" size={18} />Kitchen desk</button>}
                  <button type="button" onClick={choose(onSignOut)}><Icon name="back" size={18} />Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <button type="button" className="header-button" onClick={onSignIn}>Log in</button>
          )}
          <button type="button" className="cart-button" onClick={() => onOpen('cart')} aria-label={`Open cart, ${plural(itemCount, 'item')}`}>
            <Icon name="bag" /><span className="hide-small">Cart</span>
            {itemCount > 0 && <b key={itemCount}>{itemCount}</b>}
          </button>
        </div>
      </div>
    </header>
  );
}
