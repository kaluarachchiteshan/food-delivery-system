import { firstName, plural } from '../lib/format';
import { usePopover } from '../lib/usePopover';
import Brand from './Brand';
import Icon from './Icon';

function DeliverTo({ user, place, onPlace, onSignIn, onManage }) {
  const { ref, isOpen, toggle, choose } = usePopover();
  const addresses = user?.addresses ?? [];
  return (
    <div className="popover deliver" ref={ref}>
      <button type="button" className="deliver-button" onClick={user ? toggle : onSignIn} aria-expanded={user ? isOpen : undefined}>
        <Icon name="pin" />
        <span><small>Deliver to</small><strong>{place ? place.label ?? place.address : 'Add your address'}</strong></span>
        <Icon name="down" size={16} />
      </button>
      {isOpen && (
        <div className="popover-panel is-left">
          {addresses.map((option) => (
            <button key={option.id} type="button" aria-pressed={place?.id === option.id} onClick={choose(() => onPlace(option.id))}>
              <Icon name={place?.id === option.id ? 'check' : 'pin'} size={18} />
              <span><strong>{option.label}</strong><small>{option.address}</small></span>
            </button>
          ))}
          <button type="button" onClick={choose(onManage)}><Icon name={addresses.length ? 'pencil' : 'plus'} size={18} />{addresses.length ? 'Manage addresses' : 'Save an address'}</button>
        </div>
      )}
    </div>
  );
}

export default function Header({
  user, place, search, searchRef, itemCount, showCart, isDark,
  onSearch, onPlace, onToggleTheme, onSignIn, onSignOut, onOpen, onCart,
}) {
  const { ref, isOpen, toggle, choose } = usePopover();
  return (
    <header className="site-header">
      <div className="header-inner page">
        <Brand />
        <DeliverTo user={user} place={place} onPlace={onPlace} onSignIn={onSignIn} onManage={() => onOpen('account')} />
        <div className="search" role="search">
          <Icon name="search" />
          <input
            ref={searchRef}
            type="search"
            aria-label="Search dishes and kitchens"
            placeholder="Search dishes and kitchens"
            maxLength={60}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
          {search
            ? <button type="button" onClick={() => { onSearch(''); searchRef.current?.focus(); }} aria-label="Clear search"><Icon name="close" size={16} /></button>
            : <kbd>Ctrl K</kbd>}
        </div>
        <div className="header-actions">
          <button type="button" className="round-button is-plain" onClick={onToggleTheme} aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
            <Icon name={isDark ? 'sun' : 'moon'} />
          </button>
          {user ? (
            <div className="popover" ref={ref}>
              <button type="button" className="header-button" onClick={toggle} aria-label={`Account: ${user.name}`} aria-expanded={isOpen}>
                <Icon name="user" /><span className="hide-small">{firstName(user.name)}</span>
              </button>
              {isOpen && (
                <div className="popover-panel">
                  <p><strong>{user.name}</strong><small>{user.email}</small></p>
                  <button type="button" onClick={choose(() => onOpen('orders'))}><Icon name="receipt" size={18} />Your orders</button>
                  <button type="button" onClick={choose(() => onOpen('account'))}><Icon name="user" size={18} />Your account</button>
                  <button type="button" onClick={choose(() => onOpen('shop'))}><Icon name="shop" size={18} />Your shop</button>
                  {user.role === 'staff' && <button type="button" onClick={choose(() => onOpen('staff'))}><Icon name="pot" size={18} />Kitchen desk</button>}
                  <button type="button" onClick={choose(onSignOut)}><Icon name="back" size={18} />Sign out</button>
                </div>
              )}
            </div>
          ) : <button type="button" className="header-button" onClick={onSignIn}>Log in</button>}
          {showCart && (
            <button type="button" className="cart-button" onClick={onCart} aria-label={`Open cart, ${plural(itemCount, 'item')}`}>
              <Icon name="bag" />{itemCount > 0 && <b key={itemCount}>{itemCount}</b>}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
