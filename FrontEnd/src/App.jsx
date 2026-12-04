import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Auth from './components/Auth';
import { api } from './api';
import './App.css';

const ALL = 'All dishes';
const SAVED = 'Saved';
// Used until GET /api/menu answers; the server's values replace these.
const DEFAULT_PRICING = { freeDeliveryAt: 35, deliveryFee: 2.99, taxRate: 0.08 };
const STATUS_LABELS = {
  placed: 'Order placed',
  preparing: 'Being prepared',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const CATEGORIES = [
  { name: ALL, emoji: '🍽️' },
  { name: 'Burgers', emoji: '🍔' },
  { name: 'Pizza', emoji: '🍕' },
  { name: 'Healthy', emoji: '🥑' },
  { name: 'Pasta', emoji: '🍝' },
  { name: 'Comfort food', emoji: '🍗' },
  { name: 'Breakfast', emoji: '🥞' },
];

const ICONS = {
  arrow: <path d="M7 17 17 7M8 7h9v9" />,
  bag: <path d="M6 8h12l1 12H5L6 8Zm3 0V6a3 3 0 0 1 6 0v2" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.500 15.400 12 20 12 20Z" />,
  lock: <path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z" />,
  moon: <path d="M20 14.5A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500Z" />,
  sun: <path d="M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-14v2m0 16v2M4.900 4.900l1.400 1.400m11.400 11.400 1.400 1.400M2 12h2m16 0h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400" />,
  pin: <path d="M12 21s7-6.100 7-11.500a7 7 0 1 0-14 0C5 14.900 12 21 12 21Zm0-9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z" />,
  scooter: <path d="M6 18a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Zm12 0a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM8.500 15.500H15c0-4 1-6 3-7l-1-3h-2.500M3 11h6l1.500 4.500" />,
  search: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4-4" />,
  star: <path d="m12 4 2.400 5.100 5.600.700-4.100 3.800 1.100 5.500L12 16.400l-5 2.700 1.100-5.500L4 9.800l5.600-.700L12 4Z" />,
};

function Icon({ name, size = 20, filled = false }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

const money = (value) => `$${value.toFixed(2)}`;
const imageUrl = (id, width = 700) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;

// Keeps the layout intact when the image CDN is unreachable (offline demos, locked-down networks).
function FoodImage({ id, width, alt, ...props }) {
  const [status, setStatus] = useState('loading');
  if (status === 'failed') return <div className="image-fallback" role="img" aria-label={alt}>🍽️</div>;
  return (
    <img
      src={imageUrl(id, width)}
      alt={alt}
      className={`fade-img ${status === 'loaded' ? 'is-loaded' : ''}`}
      onLoad={() => setStatus('loaded')}
      onError={() => setStatus('failed')}
      {...props}
    />
  );
}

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

function Brand({ className = '' }) {
  return (
    <a className={`brand ${className}`} href="#top" aria-label="Crave Club home">
      <span className="brand-mark">c<span>.</span></span>
      <span className="brand-name">crave<span>club</span></span>
    </a>
  );
}

function Quantity({ item, onChange }) {
  return (
    <div className="quantity-control">
      <button onClick={() => onChange(item.id, -1)} aria-label={`Remove one ${item.name}`}>−</button>
      <span aria-live="polite">{item.quantity}</span>
      <button onClick={() => onChange(item.id, 1)} aria-label={`Add one ${item.name}`}>+</button>
    </div>
  );
}

function readStored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function App() {
  const searchInputRef = useRef(null);
  const toastTimer = useRef(null);
  const [user, setUser] = useState(() => readStored('user', null));
  const [cart, setCart] = useState(() => {
    const savedCart = readStored('crave-cart', []);
    return Array.isArray(savedCart) ? savedCart : [];
  });
  const [favorites, setFavorites] = useState(() => {
    const savedFavorites = readStored('crave-favorites', []);
    return Array.isArray(savedFavorites) ? savedFavorites : [];
  });
  const [token, setToken] = useState(() => {
    try { return localStorage.getItem('token'); } catch { return null; }
  });
  const [menu, setMenu] = useState({ status: 'loading', dishes: [], pricing: DEFAULT_PRICING, error: '' });
  const [checkoutError, setCheckoutError] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [resumeCheckout, setResumeCheckout] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [ordersView, setOrdersView] = useState(null);
  const [activeCategory, setActiveCategory] = useState(ALL);
  const [search, setSearch] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [toast, setToast] = useState('');
  const [coupon, setCoupon] = useState('');
  const [couponApplied, setCouponApplied] = useState(null);
  const [checkout, setCheckout] = useState(false);
  const [order, setOrder] = useState(null);
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('crave-theme');
      return saved === 'dark' || saved === 'light' ? saved : null;
    } catch {
      return null;
    }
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
    try { localStorage.setItem('crave-theme', next); } catch { /* storage unavailable */ }
  };

  // Fades sections in as they scroll into view. Skipped for reduced motion.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return undefined;
    const root = document.documentElement;
    root.classList.add('reveal-ready');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll('[data-reveal]').forEach((element) => observer.observe(element));
    return () => {
      observer.disconnect();
      root.classList.remove('reveal-ready');
    };
  }, []);

  const closeCart = () => {
    setCartOpen(false);
    setCheckout(false);
  };

  useEffect(() => {
    const handleKeys = (event) => {
      const isSearchShortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
      const isSlashShortcut = event.key === '/' && !event.target.matches('input, textarea, [contenteditable="true"]');
      if (isSearchShortcut || isSlashShortcut) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === 'Escape') {
        setCartOpen(false);
        setCheckout(false);
        setAuthOpen(false);
        setOrder(null);
        setOrdersView(null);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, []);

  const overlayOpen = cartOpen || authOpen || Boolean(order) || Boolean(ordersView);
  useEffect(() => {
    document.body.style.overflow = overlayOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [overlayOpen]);

  const updateCart = useCallback((nextCart) => {
    setCart(nextCart);
    try { localStorage.setItem('crave-cart', JSON.stringify(nextCart)); } catch { /* storage unavailable */ }
  }, []);

  const loadMenu = useCallback(async () => {
    setMenu((current) => ({ ...current, status: 'loading', error: '' }));
    try {
      const data = await api('/api/menu');
      setMenu({ status: 'ready', dishes: data.dishes, pricing: { ...DEFAULT_PRICING, ...data.pricing }, error: '' });
    } catch (error) {
      setMenu((current) => ({ ...current, status: 'error', error: error.message }));
    }
  }, []);

  useEffect(() => { loadMenu(); }, [loadMenu]);

  // Once the menu arrives, refresh saved bag items with current names and
  // prices, and drop dishes or favorites that are no longer on the menu.
  useEffect(() => {
    if (menu.status !== 'ready') return;
    const byId = new Map(menu.dishes.map((dish) => [dish.id, dish]));
    setCart((current) => {
      const next = current
        .filter((item) => byId.has(item.id))
        .map((item) => ({ ...byId.get(item.id), quantity: item.quantity }));
      try { localStorage.setItem('crave-cart', JSON.stringify(next)); } catch { /* storage unavailable */ }
      return next;
    });
    setFavorites((current) => current.filter((id) => byId.has(id)));
  }, [menu.status, menu.dishes]);

  const notify = useCallback((message) => {
    window.clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const signOut = useCallback((message) => {
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch { /* storage unavailable */ }
    setToken(null);
    setUser(null);
    setUserMenuOpen(false);
    setOrdersView(null);
    if (message) notify(message);
  }, [notify]);

  // A saved token may have expired while the page was closed.
  useEffect(() => {
    if (!token) return;
    api('/api/auth/me', { token })
      .then((data) => setUser(data.user))
      .catch((error) => { if (error.status === 401) signOut('Your session expired. Please sign in again.'); });
  }, [token, signOut]);

  const dishes = menu.dishes;
  const pricing = menu.pricing;
  const kitchens = useMemo(() => buildKitchens(dishes), [dishes]);

  const filteredFood = useMemo(() => dishes.filter((item) => {
    const matchesCategory = activeCategory === ALL
      || (activeCategory === SAVED ? favorites.includes(item.id) : item.category === activeCategory);
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || `${item.name} ${item.restaurant} ${item.category} ${item.description}`.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  }), [dishes, activeCategory, search, favorites]);

  // An estimate with the server's numbers; the server recalculates when the order is placed.
  const roundCents = (value) => Math.round(value * 100) / 100;
  const subtotal = roundCents(cart.reduce((sum, item) => sum + item.price * item.quantity, 0));
  const delivery = subtotal === 0 || subtotal >= pricing.freeDeliveryAt ? 0 : pricing.deliveryFee;
  const tax = roundCents(subtotal * pricing.taxRate);
  const discount = couponApplied ? roundCents(subtotal * (couponApplied.percentOff / 100)) : 0;
  const total = roundCents(subtotal + delivery + tax - discount);
  const itemCount = cart.reduce((count, item) => count + item.quantity, 0);

  const addToCart = (food) => {
    updateCart([...cart, { ...food, quantity: 1 }]);
    notify(`${food.name} added to your bag`);
  };

  const toggleFavorite = (food) => {
    const isFavorite = favorites.includes(food.id);
    const nextFavorites = isFavorite
      ? favorites.filter((id) => id !== food.id)
      : [...favorites, food.id];
    setFavorites(nextFavorites);
    localStorage.setItem('crave-favorites', JSON.stringify(nextFavorites));
    notify(isFavorite ? `${food.name} removed from your favorites` : `${food.name} saved to your favorites`);
  };

  const changeQuantity = (id, amount) => {
    updateCart(cart
      .map((item) => item.id === id ? { ...item, quantity: item.quantity + amount } : item)
      .filter((item) => item.quantity > 0));
  };

  const handleLogin = (newToken, loggedInUser) => {
    try {
      localStorage.setItem('token', newToken);
      localStorage.setItem('user', JSON.stringify(loggedInUser));
    } catch { /* storage unavailable */ }
    setToken(newToken);
    setUser(loggedInUser);
    setAuthOpen(false);
    notify(`Welcome${loggedInUser?.name ? `, ${loggedInUser.name.split(' ')[0]}` : ' back'}!`);
    // Signing in from checkout returns the customer to their bag.
    if (resumeCheckout) {
      setResumeCheckout(false);
      setCartOpen(true);
      setCheckout(true);
    }
  };

  const openSignIn = (mode = 'login') => {
    setAuthMode(mode);
    setAuthOpen(true);
  };

  const applyCoupon = async () => {
    const code = coupon.trim();
    if (!code) return;
    try {
      const found = await api(`/api/coupons/${encodeURIComponent(code)}`);
      setCouponApplied(found);
      notify(`${found.percentOff}% off — nice one!`);
    } catch (error) {
      setCouponApplied(null);
      notify(error.status === 404 ? 'Try code CRAVE10 for 10% off' : error.message);
    }
  };

  const startCheckout = () => {
    setCheckoutError('');
    if (!token) {
      setResumeCheckout(true);
      closeCart();
      openSignIn('login');
      notify('Sign in to place your order');
      return;
    }
    setCheckout(true);
  };

  const placeOrder = async (event) => {
    event.preventDefault();
    if (!cart.length || placingOrder) return;
    const form = new FormData(event.currentTarget);
    setPlacingOrder(true);
    setCheckoutError('');
    try {
      const data = await api('/api/orders', {
        method: 'POST',
        token,
        body: {
          items: cart.map((item) => ({ dishId: item.id, quantity: item.quantity })),
          coupon: couponApplied?.code,
          delivery: {
            name: form.get('name'),
            address: form.get('address'),
            phone: form.get('phone'),
            note: form.get('note'),
          },
        },
      });
      setOrder(data.order);
      updateCart([]);
      closeCart();
      setCouponApplied(null);
      setCoupon('');
    } catch (error) {
      if (error.status === 401) {
        signOut();
        setResumeCheckout(true);
        closeCart();
        openSignIn('login');
        notify(error.message);
      } else {
        setCheckoutError(error.message);
        if (/no longer available/.test(error.message)) loadMenu();
      }
    } finally {
      setPlacingOrder(false);
    }
  };

  const openOrders = async () => {
    setUserMenuOpen(false);
    setOrdersView({ status: 'loading', orders: [], error: '' });
    try {
      const data = await api('/api/orders', { token });
      setOrdersView({ status: 'ready', orders: data.orders, error: '' });
    } catch (error) {
      if (error.status === 401) signOut(error.message);
      else setOrdersView({ status: 'error', orders: [], error: error.message });
    }
  };

  const resetFilters = () => {
    setSearch('');
    setActiveCategory(ALL);
  };

  const scrollToMenu = () => document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });

  const chooseKitchen = (kitchen) => {
    const isActive = search === kitchen.name;
    setSearch(isActive ? '' : kitchen.name);
    setActiveCategory(ALL);
    if (!isActive) scrollToMenu();
  };

  const chips = [...CATEGORIES, { name: SAVED, emoji: '❤️', count: favorites.length }];
  const showBagBar = itemCount > 0 && !overlayOpen;

  return (
    <div className={`app-shell ${showBagBar ? 'has-bag-bar' : ''}`}>
      <div className="announcement">Free delivery on orders over {money(pricing.freeDeliveryAt)}. Use <strong>CRAVE10</strong> for 10% off your first bag.</div>

      <header className="site-header">
        <div className="header-inner">
          <Brand />
          <button className="delivery-location" onClick={() => notify('Delivering to Brooklyn, NY')}>
            <Icon name="pin" size={18} />
            <span><small>Delivering to</small><strong>Brooklyn, NY</strong></span>
          </button>
          <nav className="header-links" aria-label="Main navigation">
            <a href="#menu">Menu</a>
            <a href="#kitchens">Kitchens</a>
            <a href="#how-it-works">How it works</a>
          </nav>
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
              <div className="user-menu">
                <button
                  className="user-button"
                  onClick={() => setUserMenuOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                >
                  <span className="avatar">{user.name?.charAt(0)?.toUpperCase() || 'U'}</span>
                  <span className="user-name">{user.name?.split(' ')[0] || 'Account'}</span>
                </button>
                {userMenuOpen && (
                  <div className="user-dropdown" role="menu">
                    <p><strong>{user.name}</strong><small>{user.email}</small></p>
                    <button role="menuitem" onClick={openOrders}>Your orders</button>
                    <button role="menuitem" onClick={() => signOut('You have been signed out')}>Sign out</button>
                  </div>
                )}
              </div>
            ) : (
              <button className="login-button" onClick={() => openSignIn('login')}>Log in</button>
            )}
            <button className="bag-button" onClick={() => setCartOpen(true)} aria-label={`Open bag, ${itemCount} items`}>
              <Icon name="bag" size={18} />
              <span className="bag-label">Your bag</span>
              <span className="bag-count">{itemCount}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">Your neighborhood, delivered</div>
            <h1>A little joy. Right to your <em>door.</em></h1>
            <p>Good food from the spots you love, and the ones you’re about to. Delivered while it’s still delicious.</p>
            <div className="hero-actions">
              <button className="primary-button on-dark" onClick={scrollToMenu}>Find your next favorite <Icon name="arrow" size={18} /></button>
              <a className="text-link" href="#how-it-works">How it works</a>
            </div>
            <dl className="hero-stats">
              <div><dt>4.9★</dt><dd>neighborhood rating</dd></div>
              <div><dt>25 min</dt><dd>average delivery</dd></div>
              <div><dt>12k+</dt><dd>happy neighbors</dd></div>
            </dl>
          </div>
          <div className="hero-art">
            <div className="plate">
              <FoodImage id="photo-1574071318508-1cdbab80d002" width={1100} alt="Freshly baked margherita pizza topped with basil" fetchPriority="high" />
            </div>
            <svg className="spin-badge" viewBox="0 0 120 120" aria-hidden="true">
              <defs><path id="badge-circle" d="M60 60m-43 0a43 43 0 1 1 86 0a43 43 0 1 1-86 0" /></defs>
              <text><textPath href="#badge-circle">MADE WITH A LITTLE EXTRA LOVE • FRESH •</textPath></text>
            </svg>
            <div className="floating-note">
              <span className="note-icon"><Icon name="scooter" size={22} /></span>
              <span><strong>At your door</strong><small>in about 25 min</small></span>
            </div>
          </div>
        </section>

        <section className="kitchens" id="kitchens" data-reveal>
          <div className="kitchens-heading">
            <div>
              <div className="eyebrow">Local favorites</div>
              <h2>Kitchens near you</h2>
            </div>
            <p>Tap a kitchen to see only its dishes.</p>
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
                    <span>{kitchen.dishes} {kitchen.dishes === 1 ? 'dish' : 'dishes'}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="menu-section" id="menu">
          <div className="section-topline">
            <div className="eyebrow">A very good place to start</div>
            <h2>What sounds <em>good?</em></h2>
          </div>

          <div className="menu-toolbar">
            <div className="search-box">
              <Icon name="search" size={20} />
              <input
                ref={searchInputRef}
                aria-label="Search dishes and restaurants"
                placeholder="Dishes, restaurants, cravings..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              {search
                ? <button onClick={() => setSearch('')} aria-label="Clear search"><Icon name="close" size={16} /></button>
                : <kbd>Ctrl K</kbd>}
            </div>

            <div className="category-list" role="group" aria-label="Filter by food category">
              {chips.map((category) => (
                <button
                  key={category.name}
                  className={`category-chip ${activeCategory === category.name ? 'selected' : ''}`}
                  aria-pressed={activeCategory === category.name}
                  onClick={() => setActiveCategory(category.name)}
                >
                  <span>{category.emoji}</span>{category.name}
                  {category.count > 0 && <b>{category.count}</b>}
                </button>
              ))}
            </div>
          </div>

          {menu.status === 'ready' && (
            <p className="results-count" aria-live="polite">
              {filteredFood.length} {filteredFood.length === 1 ? 'dish' : 'dishes'}
              {search && <> for “{search}”</>}
            </p>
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
            {filteredFood.map((food, index) => {
              const isFavorite = favorites.includes(food.id);
              const inCart = cart.find((item) => item.id === food.id);
              return (
                <article className="food-card" key={food.id} style={{ '--i': index }}>
                  <div className="food-image-wrap">
                    <FoodImage id={food.image} alt={food.name} loading="lazy" />
                    <span className="food-tag">{food.tag}</span>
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
                    <p className="food-restaurant">{food.restaurant}</p>
                    <p className="food-description">{food.description}</p>
                    <div className="food-footer">
                      <strong>{money(food.price)}</strong>
                      {inCart
                        ? <Quantity item={inCart} onChange={changeQuantity} />
                        : <button className="add-button" onClick={() => addToCart(food)} aria-label={`Add ${food.name} to bag`}>Add +</button>}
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
        </section>

        <section className="promise-section" id="how-it-works">
          <div className="promise-inner">
            <div className="promise-heading" data-reveal>
              <div className="eyebrow">The Crave Club way</div>
              <h2>Good food. <em>No fuss.</em></h2>
              <p>A neighborhood favorite, from first tap to first bite.</p>
            </div>
            <ol className="promise-grid" data-reveal>
              <li><span className="promise-number">1</span><h3>Find your thing</h3><p>Browse the best local kitchens, picked with your cravings in mind.</p></li>
              <li><span className="promise-number">2</span><h3>Make it yours</h3><p>Choose your favorites, add a little extra, and we’ll handle the details.</p></li>
              <li><span className="promise-number">3</span><h3>Dig right in</h3><p>We bring it to your door fresh, fast, and ready for that first bite.</p></li>
            </ol>
          </div>
        </section>

        <section className="bottom-cta" data-reveal>
          <div>
            <div className="eyebrow">Your next great meal is right here</div>
            <h2>Go on, get a little crave-y.</h2>
          </div>
          <button className="primary-button on-accent" onClick={scrollToMenu}>Explore the menu <Icon name="arrow" size={18} /></button>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-top">
          <div className="footer-about">
            <Brand className="footer-brand" />
            <p>Good food brings us together.</p>
          </div>
          <nav className="footer-links" aria-label="Footer navigation">
            <a href="#menu">Menu</a>
            <a href="#kitchens">Kitchens</a>
            <a href="#how-it-works">How it works</a>
            <button onClick={() => setCartOpen(true)}>Your bag</button>
          </nav>
        </div>
        <small>© 2026 Crave Club · Free delivery on orders over {money(pricing.freeDeliveryAt)}</small>
      </footer>

      {showBagBar && (
        <button className="mobile-bag-bar" onClick={() => setCartOpen(true)}>
          <span className="bag-count">{itemCount}</span>
          <span>View your bag</span>
          <strong>{money(subtotal)}</strong>
        </button>
      )}

      {toast && <div className="toast" role="status"><span><Icon name="check" size={14} /></span>{toast}</div>}

      {cartOpen && (
        <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCart(); }}>
          <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Your bag">
            <div className="drawer-header">
              <div>
                <div className="eyebrow">{checkout ? 'Almost time to eat' : 'The good stuff'}</div>
                <h2>{checkout ? 'Delivery details' : 'Your bag'} <span>({itemCount})</span></h2>
              </div>
              <button className="close-button" onClick={closeCart} aria-label="Close bag"><Icon name="close" size={18} /></button>
            </div>
            {!cart.length ? (
              <div className="empty-cart">
                <span>🥡</span>
                <h3>Your bag’s looking a little hungry.</h3>
                <p>Let’s fix that with something delicious.</p>
                <button className="primary-button" onClick={() => { closeCart(); scrollToMenu(); }}>Explore the menu <Icon name="arrow" size={18} /></button>
              </div>
            ) : checkout ? (
              <form className="checkout-form" onSubmit={placeOrder}>
                <p className="checkout-intro">Where should we bring all that goodness?</p>
                <label>Your name<input name="name" autoComplete="name" defaultValue={user?.name || ''} placeholder="Alex Morgan" required /></label>
                <label>Delivery address<input name="address" autoComplete="street-address" placeholder="123 Your Street, Apt 4" required /></label>
                <label>Phone number<input name="phone" type="tel" autoComplete="tel" placeholder="(555) 123-4567" required /></label>
                <label>Delivery note <span className="optional">(optional)</span><textarea name="note" rows="2" maxLength={300} placeholder="Gate code, leave at the door..." /></label>
                {checkoutError && <p className="auth-message is-error" role="alert">{checkoutError}</p>}
                <button className="primary-button checkout-submit" type="submit" disabled={placingOrder}>
                  {placingOrder ? 'Placing your order...' : `Place order · ${money(total)}`}
                </button>
                <button className="text-button back-to-bag" type="button" onClick={() => setCheckout(false)}>← Back to your bag</button>
              </form>
            ) : (
              <>
                <div className="cart-items">
                  {cart.map((item) => (
                    <div className="cart-item" key={item.id}>
                      <FoodImage id={item.image} width={240} alt="" />
                      <div className="cart-item-info">
                        <h3>{item.name}</h3>
                        <p>{item.restaurant}</p>
                        <div className="cart-item-row">
                          <strong>{money(item.price * item.quantity)}</strong>
                          <Quantity item={item} onChange={changeQuantity} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="cart-bottom">
                  <div className="free-delivery">
                    <span>{subtotal >= pricing.freeDeliveryAt ? 'You unlocked free delivery!' : `Add ${money(pricing.freeDeliveryAt - subtotal)} more for free delivery`}</span>
                    <div className="progress"><i style={{ width: `${Math.min(100, (subtotal / pricing.freeDeliveryAt) * 100)}%` }} /></div>
                  </div>
                  <form className="coupon-entry" onSubmit={(event) => { event.preventDefault(); applyCoupon(); }}>
                    <input aria-label="Promo code" placeholder="Got a promo code?" value={coupon} onChange={(event) => { setCoupon(event.target.value); setCouponApplied(null); }} />
                    <button type="submit">Apply</button>
                  </form>
                  {couponApplied && <div className="coupon-success">{couponApplied.code} applied — {couponApplied.percentOff}% off</div>}
                  <div className="totals">
                    <div><span>Subtotal</span><span>{money(subtotal)}</span></div>
                    <div><span>Delivery</span><span>{delivery === 0 ? 'Free' : money(delivery)}</span></div>
                    <div><span>Estimated tax</span><span>{money(tax)}</span></div>
                    {couponApplied && <div><span>Discount</span><span>−{money(discount)}</span></div>}
                    <div className="total-line"><strong>Total</strong><strong>{money(total)}</strong></div>
                  </div>
                  <button className="primary-button checkout-button" onClick={startCheckout}>
                    {token ? 'Continue to checkout' : 'Sign in to check out'} <Icon name="arrow" size={18} />
                  </button>
                  <div className="secure-note"><Icon name="lock" size={14} /> Safe, simple, and straight to your door.</div>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {authOpen && (
        <div className="overlay centered" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
          <div className="auth-modal" role="dialog" aria-modal="true" aria-label={authMode === 'login' ? 'Log in' : 'Create an account'}>
            <div className="auth-photo">
              <FoodImage id="photo-1565299624946-b28f40a0ae38" width={700} alt="" />
              <p>Good food brings us together.</p>
            </div>
            <div className="auth-panel">
              <button className="close-button auth-close" onClick={() => { setAuthOpen(false); setResumeCheckout(false); }} aria-label="Close"><Icon name="close" size={18} /></button>
              <Auth initialMode={authMode} onLoginSuccess={handleLogin} onModeChange={setAuthMode} />
            </div>
          </div>
        </div>
      )}

      {order && (
        <div className="overlay centered" onMouseDown={(event) => { if (event.target === event.currentTarget) setOrder(null); }}>
          <div className="order-modal" role="dialog" aria-modal="true" aria-label="Order confirmed">
            <button className="close-button order-close" onClick={() => setOrder(null)} aria-label="Close"><Icon name="close" size={18} /></button>
            <div className="order-check"><Icon name="check" size={30} /></div>
            <div className="eyebrow">That was a good choice</div>
            <h2>It’s happening.</h2>
            <p>Thanks, {order.delivery.name}! Your {order.itemCount === 1 ? 'item is' : `${order.itemCount} items are`} being made fresh and will be at your door in about <strong>{order.eta}</strong>.</p>
            <dl className="order-details">
              <div><dt>Order number</dt><dd>#{order.orderNumber}</dd></div>
              <div><dt>Delivering to</dt><dd>{order.delivery.address}</dd></div>
              <div><dt>Total charged</dt><dd>{money(order.total)}{order.coupon && ` (${order.coupon} applied)`}</dd></div>
            </dl>
            <button className="primary-button" onClick={() => setOrder(null)}>Sounds delicious</button>
            <button className="text-button" onClick={() => { setOrder(null); openOrders(); }}>See your orders</button>
          </div>
        </div>
      )}

      {ordersView && (
        <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setOrdersView(null); }}>
          <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Your orders">
            <div className="drawer-header">
              <div>
                <div className="eyebrow">Order history</div>
                <h2>Your orders</h2>
              </div>
              <button className="close-button" onClick={() => setOrdersView(null)} aria-label="Close orders"><Icon name="close" size={18} /></button>
            </div>
            {ordersView.status === 'loading' && <p className="orders-note">Loading your orders...</p>}
            {ordersView.status === 'error' && (
              <div className="empty-cart">
                <h3>We couldn’t load your orders.</h3>
                <p>{ordersView.error}</p>
                <button className="primary-button" onClick={openOrders}>Try again</button>
              </div>
            )}
            {ordersView.status === 'ready' && !ordersView.orders.length && (
              <div className="empty-cart">
                <span>🧾</span>
                <h3>No orders yet.</h3>
                <p>Your orders will show up here.</p>
                <button className="primary-button" onClick={() => { setOrdersView(null); scrollToMenu(); }}>Explore the menu <Icon name="arrow" size={18} /></button>
              </div>
            )}
            {ordersView.status === 'ready' && ordersView.orders.length > 0 && (
              <ol className="order-list">
                {ordersView.orders.map((past) => (
                  <li key={past.id} className="order-card">
                    <div className="order-card-top">
                      <strong>#{past.orderNumber}</strong>
                      <span className={`order-status status-${past.status}`}>{STATUS_LABELS[past.status] || past.status}</span>
                    </div>
                    <small>{new Date(past.createdAt).toLocaleString()}</small>
                    <p>{past.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}</p>
                    <div className="order-card-bottom">
                      <span>{past.delivery.address}</span>
                      <strong>{money(past.total)}</strong>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export default App;
