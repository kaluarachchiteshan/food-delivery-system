import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import AccountDrawer from './components/AccountDrawer';
import Auth from './components/Auth';
import BottomNav from './components/BottomNav';
import Brand from './components/Brand';
import CartPanel from './components/CartPanel';
import Dialog from './components/Dialog';
import DishDialog from './components/DishDialog';
import DrawerHeader from './components/DrawerHeader';
import FoodImage from './components/FoodImage';
import Header from './components/Header';
import HomePage from './components/HomePage';
import Icon from './components/Icon';
import KitchenPage from './components/KitchenPage';
import OrderProgress from './components/OrderProgress';
import OrderTracker from './components/OrderTracker';
import OrdersDrawer from './components/OrdersDrawer';
import ShopDrawer from './components/ShopDrawer';
import StaffDrawer from './components/StaffDrawer';
import { changeLine, estimateTotals, readCart, saveCart } from './lib/cart';
import { PAYMENT_NOTE, STATUS_LABELS, clockTime, firstName, isOpen, money, plural } from './lib/format';
import { DEFAULT_PRICING, listKitchens } from './lib/menu';
import { navigate, usePath } from './lib/router';
import { forget, readStored, readText, store, storeText } from './lib/storage';
import { useLiveData } from './lib/useLiveData';
import { useLiveEvents } from './lib/useLiveEvents';
import { useMediaQuery } from './lib/useMediaQuery';
import './App.css';

const NO_FILTERS = { category: '', search: '' };
// From this width the cart stays open beside the page.
const WIDE = '(min-width: 1180px)';

const prefersDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

const readFavorites = () => {
  const saved = readStored('crave-favorites', []);
  return Array.isArray(saved) ? saved : [];
};

function App() {
  const path = usePath();
  const isWide = useMediaQuery(WIDE);
  const searchInputRef = useRef(null);
  const toastTimer = useRef(null);
  const lastStatuses = useRef(null);
  const [user, setUser] = useState(() => readStored('user', null));
  const [token, setToken] = useState(() => readText('token'));
  const [cart, setCart] = useState(readCart);
  const [favorites, setFavorites] = useState(readFavorites);
  const [menu, setMenu] = useState({ status: 'loading', dishes: [], pricing: DEFAULT_PRICING, error: '' });
  const [filters, setFilters] = useState(NO_FILTERS);
  const [coupon, setCoupon] = useState(null);
  // One layer at a time: null, 'dish', 'cart', 'auth', 'confirmed', 'orders', 'account', 'shop' or 'staff'.
  const [openLayer, setLayer] = useState(null);
  const layer = isWide && openLayer === 'cart' ? null : openLayer;
  const [checkout, setCheckout] = useState(false);
  const [placeId, setPlaceId] = useState(() => readText('crave-place'));
  const [openDishId, setOpenDishId] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [resumeCheckout, setResumeCheckout] = useState(false);
  const [resumeShop, setResumeShop] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);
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
    toastTimer.current = window.setTimeout(() => setToast(null), tone === 'error' ? 4500 : 2800);
  }, []);

  const closeLayer = useCallback(() => {
    setLayer(null);
    setResumeCheckout(false);
    setResumeShop(false);
  }, []);

  useEffect(() => {
    const handleKeys = (event) => {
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
      const gone = saved.length - kept.length;
      if (gone > 0) {
        updateCart(kept);
        notify(`${plural(gone, 'dish', 'dishes')} in your cart sold out and ${gone === 1 ? 'was' : 'were'} removed`, 'error');
      }
    } catch (error) {
      setMenu((current) => (current.dishes.length ? current : { ...current, status: 'error', error: error.message }));
    }
  }, [notify, updateCart]);

  useEffect(() => {
    loadMenu();
    window.addEventListener('crave:menu', loadMenu);
    return () => window.removeEventListener('crave:menu', loadMenu);
  }, [loadMenu]);

  const signOut = useCallback((message, tone) => {
    forget('token', 'user');
    lastStatuses.current = null;
    setCheckout(false);
    setToken(null);
    setUser(null);
    setLayer(null);
    if (message) notify(message, tone);
  }, [notify]);

  const sessionEnded = useCallback((message) => signOut(message, 'error'), [signOut]);

  const rememberUser = useCallback((nextUser) => {
    setUser(nextUser);
    // Addresses and phone numbers stay out of the browser's storage.
    store('user', { id: nextUser.id, name: nextUser.name, email: nextUser.email, role: nextUser.role });
  }, []);

  const rememberToken = useCallback((nextToken) => {
    storeText('token', nextToken);
    setToken(nextToken);
  }, []);

  // A saved token may have expired while the page was closed.
  useEffect(() => {
    if (!token) return undefined;
    let current = true;
    api('/api/auth/me', { token })
      .then((data) => { if (current) rememberUser(data.user); })
      .catch((error) => { if (current && error.status === 401) sessionEnded(error.message); });
    return () => { current = false; };
  }, [token, rememberUser, sessionEnded]);

  useLiveEvents(token);
  const orders = useLiveData('/api/orders', token, sessionEnded, 'orders');
  const activeOrder = orders.data?.orders.find(isOpen);

  // Say so when the kitchen moves an order on, wherever the customer is on the site.
  useEffect(() => {
    if (!orders.data) return;
    const before = lastStatuses.current;
    lastStatuses.current = new Map(orders.data.orders.map((order) => [order.id, order.status]));
    const moved = before && orders.data.orders.find((order) => before.has(order.id) && before.get(order.id) !== order.status);
    if (moved) notify(`Order #${moved.orderNumber}: ${STATUS_LABELS[moved.status].toLowerCase()}`);
  }, [orders.data, notify]);

  // Where to deliver: the chosen saved address, or else the last one used.
  const place = user?.addresses?.find((address) => address.id === placeId)
    ?? (user?.lastDelivery?.address ? user.lastDelivery : user?.addresses?.[0]);
  const choosePlace = (id) => {
    setPlaceId(id);
    storeText('crave-place', id);
  };

  const { dishes, pricing } = menu;
  const kitchens = useMemo(() => listKitchens(dishes), [dishes]);
  const quantities = useMemo(() => new Map(cart.map((line) => [line.id, line.quantity])), [cart]);
  const cartItems = useMemo(() => {
    const byId = new Map(dishes.map((dish) => [dish.id, dish]));
    return cart.filter((line) => byId.has(line.id)).map((line) => ({ ...byId.get(line.id), quantity: line.quantity }));
  }, [cart, dishes]);
  const recentDishes = useMemo(() => {
    const ids = new Set(orders.data?.orders.flatMap((order) => order.items.map((item) => item.dish)));
    return [...ids].map((id) => dishes.find((dish) => dish.id === id)).filter(Boolean).slice(0, 10);
  }, [orders.data, dishes]);
  const totals = estimateTotals(cartItems, pricing, coupon);
  const itemCount = cart.reduce((count, line) => count + line.quantity, 0);
  const openDish = dishes.find((dish) => dish.id === openDishId);

  const isHome = !path.startsWith('/kitchen/');
  const kitchen = isHome ? null : kitchens.find((item) => item.path === path);
  useEffect(() => {
    document.title = kitchen ? `${kitchen.name} – Crave Club` : 'Crave Club – Food delivery';
  }, [kitchen]);

  const search = (text) => {
    setFilters({ category: '', search: text });
    // Results are on the home page.
    if (text && !isHome) navigate('/');
  };
  const goHome = () => {
    setFilters(NO_FILTERS);
    closeLayer();
    navigate('/');
  };
  const changeQuantity = (id, amount) => updateCart(changeLine(cart, id, amount));

  const addToCart = (dish, quantity = 1) => {
    changeQuantity(dish.id, quantity);
    if (layer === 'dish') closeLayer();
    notify(`${dish.name} is in your cart`);
  };

  const showDish = (dish) => {
    setOpenDishId(dish.id);
    setLayer('dish');
  };

  const surprise = () => showDish(dishes[Math.floor(Math.random() * dishes.length)]);

  const toggleFavorite = (dish) => {
    const next = favorites.includes(dish.id) ? favorites.filter((id) => id !== dish.id) : [...favorites, dish.id];
    setFavorites(next);
    store('crave-favorites', next);
  };

  const openSignIn = () => {
    setAuthMode('login');
    setLayer('auth');
  };

  const handleLogin = (newToken, loggedInUser, isNew) => {
    rememberToken(newToken);
    rememberUser(loggedInUser);
    // Signing in from checkout returns the customer to it.
    const resumes = resumeCheckout && cart.length > 0;
    setCheckout(resumes);
    setLayer(resumes ? 'cart' : resumeShop ? 'shop' : null);
    setResumeCheckout(false);
    setResumeShop(false);
    notify(`${isNew ? 'Welcome' : 'Welcome back'}, ${firstName(loggedInUser.name)}!`);
  };

  const signInToCheckout = () => {
    setResumeCheckout(true);
    openSignIn();
  };

  const openShop = () => {
    if (token) return setLayer('shop');
    setResumeShop(true);
    return openSignIn();
  };

  const applyOffer = async () => {
    try {
      const found = await api('/api/coupons/CRAVE10');
      setCoupon(found);
      notify(`${found.code} takes ${found.percentOff}% off your order`);
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const handleOrdered = (placed) => {
    setPlacedOrder(placed);
    setCheckout(false);
    setLayer('confirmed');
    updateCart([]);
    setCoupon(null);
    setUser((current) => current && { ...current, lastDelivery: { address: placed.delivery.address, phone: placed.delivery.phone } });
    orders.reload();
  };

  const reorder = (past) => {
    const available = past.items.filter((item) => dishes.some((dish) => dish.id === item.dish));
    if (!available.length) {
      notify('These dishes are not on the menu right now', 'error');
      return;
    }
    setCheckout(false);
    updateCart(available.reduce((lines, item) => changeLine(lines, item.dish, item.quantity), cart));
    setLayer('cart');
    if (available.length < past.items.length) notify('Some dishes are not on the menu right now', 'error');
    else notify('Added to your cart');
  };

  // The confirmation keeps following the order while it is open.
  const confirmed = orders.data?.orders.find((order) => order.id === placedOrder?.id) ?? placedOrder;
  const showCartBar = itemCount > 0 && !layer && !isWide;
  const actions = { quantities, favorites, onOpen: showDish, onAdd: addToCart, onFavorite: toggleFavorite };
  const cartTitle = checkout ? 'Delivery details' : 'Your cart';
  const cartPanel = (
    <CartPanel
      key={user?.id ?? 'guest'}
      items={cartItems}
      itemCount={itemCount}
      totals={totals}
      pricing={pricing}
      menuStatus={menu.status}
      coupon={coupon}
      user={user}
      place={place}
      token={token}
      checkout={checkout}
      onCheckout={() => (token ? setCheckout(true) : signInToCheckout())}
      onBack={() => setCheckout(false)}
      onBrowse={isWide ? undefined : goHome}
      onChange={changeQuantity}
      onRetryMenu={loadMenu}
      onCoupon={setCoupon}
      onOrdered={handleOrdered}
      onSignedOut={(message) => { sessionEnded(message); signInToCheckout(); }}
      onDishesChanged={loadMenu}
    />
  );

  return (
    <div className={`app ${showCartBar ? 'has-cart-bar' : ''}`}>
      <a className="skip-link" href="#content">Skip to the food</a>
      <Header
        user={user}
        place={place}
        search={filters.search}
        searchRef={searchInputRef}
        itemCount={itemCount}
        showCart={!isWide}
        isDark={isDark}
        onSearch={search}
        onPlace={choosePlace}
        onToggleTheme={toggleTheme}
        onSignIn={openSignIn}
        onSignOut={() => signOut('You are signed out')}
        onOpen={setLayer}
        onCart={() => setLayer('cart')}
      />
      {token && activeOrder && <OrderTracker order={activeOrder} onOpen={() => setLayer('orders')} />}

      <div className="layout">
        <div className="layout-main">
          <main id="content" className="page">
            {isHome ? (
              <HomePage
                menu={menu}
                kitchens={kitchens}
                filters={filters}
                onFilters={setFilters}
                recentDishes={recentDishes}
                isOfferApplied={coupon?.code === 'CRAVE10'}
                onOffer={applyOffer}
                onSurprise={surprise}
                onRetry={loadMenu}
                actions={actions}
              />
            ) : <KitchenPage kitchen={kitchen} menu={menu} onRetry={loadMenu} actions={actions} />}
          </main>
          <footer className="site-footer page">
            <Brand />
            <button type="button" className="link-button" onClick={openShop}><Icon name="shop" size={18} />Sell on Crave Club</button>
            <small>© {new Date().getFullYear()} Crave Club. {PAYMENT_NOTE}</small>
          </footer>
        </div>
        {isWide && (
          <aside className="cart-side" aria-label={cartTitle}>
            <h2>{cartTitle}</h2>
            <div className="cart-panel">{cartPanel}</div>
          </aside>
        )}
      </div>

      {showCartBar && (
        <button type="button" className="cart-bar" onClick={() => setLayer('cart')}>
          <b>{itemCount}</b><span>View cart</span><strong>{money(totals.subtotal)}</strong>
        </button>
      )}
      <BottomNav
        isHome={isHome && !layer}
        hasOrder={Boolean(token && activeOrder)}
        onHome={goHome}
        onSearch={() => { window.scrollTo({ top: 0 }); searchInputRef.current?.focus(); }}
        onOrders={() => (token ? setLayer('orders') : openSignIn())}
        onAccount={() => (token ? setLayer('account') : openSignIn())}
      />

      {toast && (
        <div className={`toast is-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
          <Icon name={toast.tone === 'error' ? 'alert' : 'check'} size={18} />{toast.message}
        </div>
      )}

      {layer === 'dish' && openDish && (
        <DishDialog
          dish={openDish}
          inCart={quantities.get(openDish.id) ?? 0}
          isFavorite={favorites.includes(openDish.id)}
          onClose={closeLayer}
          onAdd={addToCart}
          onFavorite={toggleFavorite}
        />
      )}

      {layer === 'cart' && (
        <Dialog label={cartTitle} className="drawer" onClose={closeLayer}>
          <DrawerHeader title={cartTitle} onClose={closeLayer} closeLabel="Close cart" />
          <div className="drawer-body cart-panel">{cartPanel}</div>
        </Dialog>
      )}

      {layer === 'auth' && (
        <Dialog centered label={authMode === 'login' ? 'Log in' : 'Create an account'} className="auth-dialog" onClose={closeLayer}>
          <div className="auth-photo"><FoodImage id="photo-1565299624946-b28f40a0ae38" width={700} alt="" /></div>
          <button type="button" className="round-button dialog-close" onClick={closeLayer} aria-label="Close"><Icon name="close" size={19} /></button>
          <Auth mode={authMode} onModeChange={setAuthMode} onLoginSuccess={handleLogin} />
        </Dialog>
      )}

      {layer === 'confirmed' && (
        <Dialog centered label="Order confirmed" className="confirmed-dialog" onClose={closeLayer}>
          <button type="button" className="round-button dialog-close" onClick={closeLayer} aria-label="Close"><Icon name="close" size={19} /></button>
          <h2>Thanks, {firstName(confirmed.delivery.name)}. We’re on it.</h2>
          <p>Order #{confirmed.orderNumber} should reach you by <strong>{clockTime(confirmed.dueAt)}</strong>.</p>
          <OrderProgress order={confirmed} />
          <dl>
            <div><dt>Delivering to</dt><dd>{confirmed.delivery.address}</dd></div>
            <div><dt>{plural(confirmed.itemCount, 'item')}{confirmed.coupon && `, ${confirmed.coupon} applied`}</dt><dd>{money(confirmed.total)}</dd></div>
          </dl>
          <button type="button" className="primary-button is-wide" onClick={() => setLayer('orders')}>Follow your order</button>
          <p className="muted small centered-text">{PAYMENT_NOTE}</p>
        </Dialog>
      )}

      {layer === 'orders' && token && (
        <OrdersDrawer
          orders={orders}
          token={token}
          onClose={closeLayer}
          onBrowse={goHome}
          onReorder={reorder}
          onSignedOut={sessionEnded}
          notify={notify}
        />
      )}

      {layer === 'account' && user && (
        <AccountDrawer
          user={user}
          token={token}
          onClose={closeLayer}
          onUser={rememberUser}
          onToken={rememberToken}
          onSignedOut={sessionEnded}
          notify={notify}
        />
      )}

      {layer === 'shop' && token && (
        <ShopDrawer
          token={token}
          onClose={closeLayer}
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
