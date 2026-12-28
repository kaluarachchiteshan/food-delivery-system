import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import Auth from './components/Auth';
import CartDrawer from './components/CartDrawer';
import Dialog from './components/Dialog';
import FoodImage from './components/FoodImage';
import Icon from './components/Icon';
import OrdersDrawer from './components/OrdersDrawer';
import Quantity from './components/Quantity';
import StaffDrawer from './components/StaffDrawer';
import { changeLine, estimateTotals, readCart, saveCart } from './lib/cart';
import { PAYMENT_NOTE, money, plural } from './lib/format';
import { forget, readStored, readText, store, storeText } from './lib/storage';
import './App.css';

const ALL = 'All dishes';
const SAVED = 'Saved';
// Used until GET /api/menu answers; the server's values replace these.
const DEFAULT_PRICING = { freeDeliveryAt: 10500, deliveryFee: 897, taxRate: 0.08 };
// Preferred order; a category that is new on the menu is added after these.
const CATEGORY_ORDER = ['Pizza', 'Burgers', 'Pasta', 'Comfort food', 'Healthy', 'Breakfast'];

const minutes = (food) => Number.parseInt(food.time, 10) || Infinity;
const SORTS = {
  recommended: { label: 'Recommended', compare: (a, b) => Number(b.category === 'Pizza') - Number(a.category === 'Pizza') },
  rating: { label: 'Top rated', compare: (a, b) => b.rating - a.rating },
  fastest: { label: 'Fastest', compare: (a, b) => minutes(a) - minutes(b) },
  cheapest: { label: 'Price: low to high', compare: (a, b) => a.price - b.price },
  priciest: { label: 'Price: high to low', compare: (a, b) => b.price - a.price },
};

// One entry per restaurant, built from the menu so the two never disagree.
const buildKitchens = (dishes) => Object.values(dishes.reduce((kitchens, food) => {
  const kitchen = kitchens[food.restaurant] ??= {
    name: food.restaurant,
    cuisine: food.category,
    image: food.image,
    time: food.time,
    dishes: 0,
    ratingTotal: 0,
  };
  kitchen.dishes += 1;
  kitchen.ratingTotal += Number(food.rating);
  return kitchens;
}, {})).map(({ ratingTotal, ...kitchen }) => ({ ...kitchen, rating: (ratingTotal / kitchen.dishes).toFixed(1) }));

const prefersDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

const readFavorites = () => {
  const saved = readStored('crave-favorites', []);
  return Array.isArray(saved) ? saved : [];
};

const scrollToMenu = () => document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });

function Brand({ className = '' }) {
  return (
    <a className={`brand ${className}`} href="#top" aria-label="Crave Club home">
      <span className="brand-mark" aria-hidden="true">C</span>
      <span className="brand-name">Crave <span>Club</span></span>
    </a>
  );
}

function App() {
  const searchInputRef = useRef(null);
  const userMenuRef = useRef(null);
  const toastTimer = useRef(null);
  const [user, setUser] = useState(() => readStored('user', null));
  const [token, setToken] = useState(() => readText('token'));
  const [cart, setCart] = useState(readCart);
  const [favorites, setFavorites] = useState(readFavorites);
  const [menu, setMenu] = useState({ status: 'loading', dishes: [], pricing: DEFAULT_PRICING, error: '' });
  const [activeCategory, setActiveCategory] = useState(ALL);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('recommended');
  const [coupon, setCoupon] = useState(null);
  // One layer at a time: null, 'cart', 'checkout', 'auth', 'confirmed', 'orders' or 'staff'.
  const [layer, setLayer] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [resumeCheckout, setResumeCheckout] = useState(false);
  const [order, setOrder] = useState(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(() => {
    const saved = readText('crave-theme');
    return saved === 'dark' || saved === 'light' ? saved : null;
  });
  const isDark = theme ? theme === 'dark' : prefersDark();

  useEffect(() => {
    const root = document.documentElement;
    if (theme) root.dataset.theme = theme;
    else delete root.dataset.theme;
  }, [theme]);

  const toggleTheme = () => {
    const next = isDark ? 'light' : 'dark';
    setTheme(next);
    storeText('crave-theme', next);
  };

  const notify = useCallback((message, tone = 'success') => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), tone === 'error' ? 4500 : 2600);
  }, []);

  const closeLayer = useCallback(() => {
    setLayer(null);
    setResumeCheckout(false);
  }, []);

  useEffect(() => {
    const handleKeys = (event) => {
      if (event.key === 'Escape') setUserMenuOpen(false);
      if (layer) return;
      const isSearchShortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
      const isTyping = event.target.closest?.('input, textarea, select, [contenteditable="true"]');
      if (isSearchShortcut || (event.key === '/' && !isTyping)) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [layer]);

  useEffect(() => {
    if (!userMenuOpen) return undefined;
    const closeOutside = (event) => { if (!userMenuRef.current?.contains(event.target)) setUserMenuOpen(false); };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, [userMenuOpen]);

  const updateCart = useCallback((next) => {
    setCart(next);
    saveCart(next);
  }, []);

  const loadMenu = useCallback(async () => {
    setMenu((current) => ({ ...current, status: current.dishes.length ? current.status : 'loading', error: '' }));
    try {
      const data = await api('/api/menu');
      setMenu({ status: 'ready', dishes: data.dishes, pricing: { ...DEFAULT_PRICING, ...data.pricing }, error: '' });
      // Take dishes that left the menu out of the cart, and say so.
      const ids = new Set(data.dishes.map((dish) => dish.id));
      const saved = readCart();
      const kept = saved.filter((line) => ids.has(line.id));
      if (kept.length < saved.length) {
        updateCart(kept);
        notify(`${plural(saved.length - kept.length, 'dish', 'dishes')} in your cart sold out and ${saved.length - kept.length === 1 ? 'was' : 'were'} removed`, 'error');
      }
    } catch (error) {
      setMenu((current) => (current.dishes.length ? current : { ...current, status: 'error', error: error.message }));
    }
  }, [notify, updateCart]);

  useEffect(() => { loadMenu(); }, [loadMenu]);

  const signOut = useCallback((message, tone) => {
    forget('token', 'user');
    setToken(null);
    setUser(null);
    setUserMenuOpen(false);
    setLayer(null);
    if (message) notify(message, tone);
  }, [notify]);

  const sessionEnded = useCallback((message) => signOut(message, 'error'), [signOut]);

  const rememberUser = useCallback((nextUser) => {
    setUser(nextUser);
    // The address and phone number stay out of the browser's storage.
    store('user', { id: nextUser.id, name: nextUser.name, email: nextUser.email, role: nextUser.role });
  }, []);

  // A saved token may have expired while the page was closed.
  useEffect(() => {
    if (!token) return undefined;
    let current = true;
    api('/api/auth/me', { token })
      .then((data) => { if (current) rememberUser(data.user); })
      .catch((error) => { if (current && error.status === 401) sessionEnded('Your session expired. Please sign in again.'); });
    return () => { current = false; };
  }, [token, rememberUser, sessionEnded]);

  const { dishes, pricing } = menu;
  const kitchens = useMemo(() => buildKitchens(dishes), [dishes]);
  const cartItems = useMemo(() => {
    const byId = new Map(dishes.map((dish) => [dish.id, dish]));
    return cart.filter((line) => byId.has(line.id)).map((line) => ({ ...byId.get(line.id), quantity: line.quantity }));
  }, [cart, dishes]);
  const totals = estimateTotals(cartItems, pricing, coupon);
  const itemCount = cart.reduce((count, line) => count + line.quantity, 0);
  const savedCount = dishes.filter((dish) => favorites.includes(dish.id)).length;

  const chips = useMemo(() => {
    const onMenu = new Set(dishes.map((dish) => dish.category));
    const known = CATEGORY_ORDER.filter((name) => !dishes.length || onMenu.has(name));
    return [ALL, ...known, ...[...onMenu].filter((name) => !CATEGORY_ORDER.includes(name)), SAVED];
  }, [dishes]);

  const filteredFood = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return dishes.filter((item) => {
      const matchesCategory = activeCategory === ALL
        || (activeCategory === SAVED ? favorites.includes(item.id) : item.category === activeCategory);
      const searchable = `${item.name} ${item.restaurant} ${item.category} ${item.tag} ${item.description}`.toLowerCase();
      return matchesCategory && words.every((word) => searchable.includes(word));
    }).sort(SORTS[sort].compare);
  }, [dishes, activeCategory, search, favorites, sort]);

  const changeQuantity = (id, amount) => updateCart(changeLine(cart, id, amount));

  const addToCart = (food) => {
    changeQuantity(food.id, 1);
    notify(`${food.name} added to your cart`);
  };

  const toggleFavorite = (food) => {
    const isFavorite = favorites.includes(food.id);
    const next = isFavorite ? favorites.filter((id) => id !== food.id) : [...favorites, food.id];
    setFavorites(next);
    store('crave-favorites', next);
    notify(isFavorite ? `${food.name} removed from your favorites` : `${food.name} saved to your favorites`);
  };

  const openSignIn = (mode = 'login') => {
    setAuthMode(mode);
    setLayer('auth');
  };

  const handleLogin = (newToken, loggedInUser, isNew) => {
    storeText('token', newToken);
    setToken(newToken);
    rememberUser(loggedInUser);
    // Signing in from checkout returns the customer to it.
    setLayer(resumeCheckout && cart.length ? 'checkout' : null);
    setResumeCheckout(false);
    notify(`${isNew ? 'Welcome' : 'Welcome back'}, ${loggedInUser.name.split(' ')[0]}!`);
  };

  const signInToCheckout = () => {
    setResumeCheckout(true);
    openSignIn('login');
  };

  const applyOffer = async () => {
    try {
      const found = await api('/api/coupons/CRAVE10');
      setCoupon(found);
      notify(`${found.code} applied: ${found.percentOff}% off`);
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const handleOrdered = (placed) => {
    setOrder(placed);
    setLayer('confirmed');
    updateCart([]);
    setCoupon(null);
    setUser((current) => current && { ...current, lastDelivery: { address: placed.delivery.address, phone: placed.delivery.phone } });
  };

  const reorder = (past) => {
    const available = past.items.filter((item) => dishes.some((dish) => dish.id === item.dish));
    if (!available.length) {
      notify('These dishes are not on the menu right now', 'error');
      return;
    }
    updateCart(available.reduce((lines, item) => changeLine(lines, item.dish, item.quantity), cart));
    setLayer('cart');
    if (available.length < past.items.length) notify('Some dishes are not on the menu right now', 'error');
    else notify('Added to your cart');
  };

  const openFromUserMenu = (next) => {
    setUserMenuOpen(false);
    setLayer(next);
  };

  const resetFilters = () => {
    setSearch('');
    setActiveCategory(ALL);
  };

  const browseMenu = () => {
    closeLayer();
    scrollToMenu();
  };

  const chooseKitchen = (kitchen) => {
    const isActive = search === kitchen.name;
    setSearch(isActive ? '' : kitchen.name);
    setActiveCategory(ALL);
    if (!isActive) scrollToMenu();
  };

  const showBagBar = itemCount > 0 && !layer;

  return (
    <div className={`app-shell ${showBagBar ? 'has-bag-bar' : ''}`}>
      <header className="site-header">
        <div className="header-inner">
          <nav className="header-links" aria-label="Main navigation">
            <a href="#menu" onClick={resetFilters}>Menu</a>
            <a href="#kitchens">Kitchens</a>
            <a href="#how-it-works">How it works</a>
          </nav>
          <Brand />
          <div className="header-actions">
            <button
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Light theme' : 'Dark theme'}
            >
              <Icon name={isDark ? 'sun' : 'moon'} size={19} />
            </button>
            {user ? (
              <div className="user-menu" ref={userMenuRef}>
                <button
                  className="user-button"
                  onClick={() => setUserMenuOpen((open) => !open)}
                  aria-label={`Account: ${user.name}`}
                  aria-expanded={userMenuOpen}
                >
                  <span className="avatar">{user.name?.charAt(0)?.toUpperCase() || 'U'}</span>
                  <span className="user-name">{user.name?.split(' ')[0] || 'Account'}</span>
                </button>
                {userMenuOpen && (
                  <div className="user-dropdown">
                    <p><strong>{user.name}</strong><small>{user.email}</small></p>
                    <button onClick={() => openFromUserMenu('orders')}>Your orders</button>
                    {user.role === 'staff' && <button onClick={() => openFromUserMenu('staff')}>Kitchen desk</button>}
                    <button onClick={() => signOut('You have been signed out')}>Sign out</button>
                  </div>
                )}
              </div>
            ) : (
              <button className="login-button" onClick={() => openSignIn('login')}>Log in</button>
            )}
            <button className="bag-button" onClick={() => setLayer('cart')} aria-label={`Open cart, ${plural(itemCount, 'item')}`}>
              <Icon name="bag" size={18} />
              <span className="bag-label">Cart</span>
              <span className="bag-count">{itemCount}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-art">
            <FoodImage id="crave-evening-table" width={1800} alt="Wood-fired pizza on a rustic restaurant table" fetchPriority="high" />
          </div>
          <div className="hero-copy">
            <h1 id="hero-title">The good<br />food club.</h1>
            <p>Pizza from the oven, burgers from the grill. Your favourite kitchens, all in one place.</p>
            <div className="hero-actions">
              <button className="primary-button" onClick={() => { resetFilters(); scrollToMenu(); }}>Browse menu <Icon name="arrow" size={18} /></button>
              <button className="hero-secondary" onClick={() => { setSearch(''); setActiveCategory('Pizza'); scrollToMenu(); }}>Order pizza</button>
            </div>
          </div>
        </section>

        <section className="order-benefits" aria-label="Ordering offers">
          <div className="benefits-inner">
            <div className="benefit-delivery"><Icon name="scooter" size={32} /><div><strong>Delivered to your door</strong><span>Free delivery from {money(pricing.freeDeliveryAt)}</span></div></div>
            <div className="benefit-offer"><div><strong>Save 10% on your order</strong><span>Use promo code CRAVE10</span></div><button className="offer-code" onClick={applyOffer} disabled={coupon?.code === 'CRAVE10'}>{coupon?.code === 'CRAVE10' ? 'Applied' : 'Apply offer'}<Icon name={coupon?.code === 'CRAVE10' ? 'check' : 'arrow'} size={16} /></button></div>
          </div>
        </section>

        <section className="menu-section" id="menu">
          <div className="section-topline">
            <div><h2>Explore our menu</h2><p className="currency-note">Prices in Sri Lankan rupees (LKR).</p></div>
            <div className="search-box">
              <Icon name="search" size={20} />
              <input
                ref={searchInputRef}
                aria-label="Search dishes and restaurants"
                placeholder="Search dishes or kitchens"
                maxLength={60}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              {search
                ? <button onClick={() => setSearch('')} aria-label="Clear search"><Icon name="close" size={16} /></button>
                : <kbd>Ctrl K</kbd>}
            </div>

          </div>
          <div className="menu-layout">
            <aside className="menu-sidebar" aria-label="Menu categories">
              <h3>Categories</h3>
              <div className="category-list" role="group" aria-label="Filter by food category">
                {chips.map((name) => (
                  <button
                    key={name}
                    className={`category-chip ${activeCategory === name ? 'selected' : ''}`}
                    aria-pressed={activeCategory === name}
                    onClick={() => setActiveCategory(name)}
                  >
                    {name === SAVED && <Icon name="heart" size={16} />}{name}
                    {name === SAVED && savedCount > 0 && <b>{savedCount}</b>}
                  </button>
                ))}
              </div>
            </aside>
            <div className="menu-results">
              {menu.status === 'ready' && (
                <div className="results-bar">
                  <p className="results-count" aria-live="polite">
                    {plural(filteredFood.length, 'dish', 'dishes')}
                    {search.trim() && <> for “{search.trim()}”</>}
                  </p>
                  <label className="sort-select">
                    Sort by
                    <select value={sort} onChange={(event) => setSort(event.target.value)}>
                      {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                  </label>
                </div>
              )}

              {menu.status === 'loading' && (
                <div className="food-grid" aria-busy="true" aria-label="Loading the menu">
                  {Array.from({ length: 4 }, (_, index) => <div className="food-card skeleton-card" key={index} />)}
                </div>
              )}

              {menu.status === 'error' && (
                <div className="empty-results" role="alert">
                  <span>🍳</span>
                  <h3>The menu is warming up.</h3>
                  <p>{menu.error}</p>
                  <button className="primary-button" onClick={loadMenu}>Try again</button>
                </div>
              )}

              <div className="food-grid" hidden={menu.status !== 'ready'}>
                {filteredFood.map((food) => {
                  const isFavorite = favorites.includes(food.id);
                  const inCart = cartItems.find((item) => item.id === food.id);
                  return (
                    <article className="food-card" key={food.id}>
                      <div className="food-image-wrap">
                        <FoodImage id={food.image} alt={food.name} loading="lazy" />
                        <button
                          className={`favorite-button ${isFavorite ? 'is-favorite' : ''}`}
                          aria-label={isFavorite ? `Remove ${food.name} from favorites` : `Save ${food.name} to favorites`}
                          aria-pressed={isFavorite}
                          onClick={() => toggleFavorite(food)}
                        ><Icon name="heart" size={18} filled={isFavorite} /></button>
                      </div>
                      <div className="food-card-content">
                        <div className="food-meta">
                          <span className="food-rating"><Icon name="star" size={14} filled />{Number(food.rating).toFixed(1)}</span>
                          <span>{food.time}</span>
                        </div>
                        <h3>{food.name}</h3>
                        <p className="food-restaurant">{food.restaurant} {food.tag && <span>· {food.tag}</span>}</p>
                        <p className="food-description">{food.description}</p>
                        <div className="food-footer">
                          <strong>{money(food.price)}</strong>
                          {inCart
                            ? <Quantity item={inCart} onChange={changeQuantity} />
                            : <button className="add-button" onClick={() => addToCart(food)} aria-label={`Add ${food.name} to cart`}>Add to cart <span aria-hidden="true">+</span></button>}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              {menu.status === 'ready' && !filteredFood.length && (
                <div className="empty-results">
                  <span>🥣</span>
                  <h3>{activeCategory === SAVED && !search ? 'Nothing saved yet.' : 'No bites found just yet.'}</h3>
                  <p>{activeCategory === SAVED && !search ? 'Tap the heart on a dish to keep it here.' : 'Try another search or choose a different category.'}</p>
                  <button className="text-button" onClick={resetFilters}>Show me everything</button>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="kitchens" id="kitchens" hidden={!kitchens.length}>
          <div className="kitchens-heading">
            <div>
              <h2>Our kitchens</h2>
            </div>
            <p>Select a kitchen to discover its menu.</p>
          </div>
          <div className="kitchen-list">
            {kitchens.map((kitchen) => (
              <button
                key={kitchen.name}
                className={`kitchen ${search === kitchen.name ? 'selected' : ''}`}
                aria-pressed={search === kitchen.name}
                onClick={() => chooseKitchen(kitchen)}
              >
                <span className="kitchen-photo"><FoodImage id={kitchen.image} width={200} alt="" loading="lazy" /></span>
                <span className="kitchen-info">
                  <strong>{kitchen.name}</strong>
                  <small>{kitchen.cuisine} · {kitchen.time}</small>
                  <span className="kitchen-meta">
                    <span className="food-rating"><Icon name="star" size={13} filled />{kitchen.rating}</span>
                    <span>{plural(kitchen.dishes, 'dish', 'dishes')}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="promise-section" id="how-it-works">
          <div className="promise-inner">
            <div className="promise-heading">
              <h2>How it works</h2>
            </div>
            <ol className="promise-grid">
              <li><span className="promise-icon"><Icon name="search" size={25} /></span><h3>Find a dish</h3><p>Explore local kitchens and find something you love.</p></li>
              <li><span className="promise-icon"><Icon name="bag" size={25} /></span><h3>Place your order</h3><p>Add your favorites to your cart and enter your delivery details.</p></li>
              <li><span className="promise-icon"><Icon name="scooter" size={25} /></span><h3>Enjoy your meal</h3><p>Your dishes are prepared and delivered to your door.</p></li>
            </ol>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-top">
          <div className="footer-about">
            <Brand className="footer-brand" />
            <p>Local kitchens. Delivered to your door.</p>
          </div>
          <nav className="footer-links" aria-label="Footer navigation">
            <a href="#menu">Menu</a>
            <a href="#kitchens">Kitchens</a>
            <a href="#how-it-works">How it works</a>
            <button onClick={() => setLayer('cart')}>Cart</button>
          </nav>
        </div>
        <small>© {new Date().getFullYear()} Crave Club · {PAYMENT_NOTE}</small>
      </footer>

      {showBagBar && (
        <button className="mobile-bag-bar" onClick={() => setLayer('cart')}>
          <span className="bag-count">{itemCount}</span>
          <span>View cart</span>
          <strong>{money(totals.subtotal)}</strong>
        </button>
      )}

      {toast && <div className={`toast is-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}><span><Icon name={toast.tone === 'error' ? 'alert' : 'check'} size={14} /></span>{toast.message}</div>}

      {(layer === 'cart' || layer === 'checkout') && (
        <CartDrawer
          items={cartItems}
          itemCount={itemCount}
          totals={totals}
          pricing={pricing}
          menuStatus={menu.status}
          coupon={coupon}
          user={user}
          token={token}
          checkout={layer === 'checkout'}
          onCheckout={() => (token ? setLayer('checkout') : signInToCheckout())}
          onBack={() => setLayer('cart')}
          onClose={closeLayer}
          onBrowse={browseMenu}
          onChange={changeQuantity}
          onRetryMenu={loadMenu}
          onCoupon={setCoupon}
          onOrdered={handleOrdered}
          onSignedOut={(message) => { sessionEnded(message); signInToCheckout(); }}
          onDishesChanged={loadMenu}
        />
      )}

      {layer === 'auth' && (
        <Dialog centered label={authMode === 'login' ? 'Log in' : 'Create an account'} className="auth-modal" onClose={closeLayer}>
          <div className="auth-photo">
            <FoodImage id="photo-1565299624946-b28f40a0ae38" width={700} alt="" />
          </div>
          <div className="auth-panel">
            <button className="close-button auth-close" onClick={closeLayer} aria-label="Close"><Icon name="close" size={18} /></button>
            <Auth mode={authMode} onModeChange={setAuthMode} onLoginSuccess={handleLogin} />
          </div>
        </Dialog>
      )}

      {layer === 'confirmed' && (
        <Dialog centered label="Order confirmed" className="order-modal" onClose={closeLayer}>
          <button className="close-button order-close" onClick={closeLayer} aria-label="Close"><Icon name="close" size={18} /></button>
          <div className="order-check"><Icon name="check" size={30} /></div>
          <h2>Order confirmed.</h2>
          <p>Thanks, {order.delivery.name}! We have your order for {plural(order.itemCount, 'item')}. Estimated delivery: <strong>{order.eta}</strong>.</p>
          <dl className="order-details">
            <div><dt>Order number</dt><dd>#{order.orderNumber}</dd></div>
            <div><dt>Delivering to</dt><dd>{order.delivery.address}</dd></div>
            <div><dt>Order total</dt><dd>{money(order.total)}{order.coupon && ` (${order.coupon} applied)`}</dd></div>
          </dl>
          <p className="currency-note order-currency-note">{PAYMENT_NOTE}</p>
          <button className="primary-button" onClick={() => setLayer('orders')}>Follow your order</button>
          <button className="text-button" onClick={closeLayer}>Continue browsing</button>
        </Dialog>
      )}

      {layer === 'orders' && (
        <OrdersDrawer
          token={token}
          onClose={closeLayer}
          onBrowse={browseMenu}
          onReorder={reorder}
          onSignedOut={sessionEnded}
          notify={notify}
        />
      )}

      {layer === 'staff' && (
        <StaffDrawer
          token={token}
          onClose={() => { closeLayer(); loadMenu(); }}
          onSignedOut={sessionEnded}
          notify={notify}
        />
      )}
    </div>
  );
}

export default App;
