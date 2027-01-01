export const SAVED = 'Saved';

// Used until GET /api/menu answers; the server's values replace these.
export const DEFAULT_PRICING = { freeDeliveryAt: 10500, deliveryFee: 897, taxRate: 0.08 };

// Preferred order; a category that is new on the menu is added after these.
const CATEGORY_ORDER = ['Rice & curry', 'Pizza', 'Burgers', 'Pasta', 'Comfort food', 'Healthy', 'Breakfast', 'Sides', 'Desserts', 'Drinks'];

const minutes = (item) => Number.parseInt(item.time, 10) || Infinity;

export const SORTS = {
  recommended: { label: 'Recommended', compare: () => 0 },
  rating: { label: 'Top rated', compare: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) },
  fastest: { label: 'Fastest', compare: (a, b) => minutes(a) - minutes(b) },
  cheapest: { label: 'Price: low to high', compare: (a, b) => a.price - b.price },
  priciest: { label: 'Price: high to low', compare: (a, b) => b.price - a.price },
};

// "Bird & Batter" -> "bird-batter", for the address of the kitchen's page.
// Must match nameKeyOf in BackEnd/lib/shopName.js.
const toSlug = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

const categoryRank = (name) => {
  const rank = CATEGORY_ORDER.indexOf(name);
  return rank === -1 ? CATEGORY_ORDER.length : rank;
};

// [{ name, image, dishes }] in menu order; the photo is that of the first dish.
export const groupByCategory = (dishes) => {
  const groups = new Map();
  for (const dish of dishes) {
    if (!groups.has(dish.category)) groups.set(dish.category, { name: dish.category, image: dish.image, dishes: [] });
    groups.get(dish.category).dishes.push(dish);
  }
  return [...groups.values()].sort((a, b) => categoryRank(a.name) - categoryRank(b.name));
};

// One entry per restaurant, built from the menu so the two never disagree.
export const listKitchens = (dishes) => {
  const kitchens = new Map();
  for (const dish of dishes) {
    if (!kitchens.has(dish.restaurant)) kitchens.set(dish.restaurant, []);
    kitchens.get(dish.restaurant).push(dish);
  }
  return [...kitchens].map(([name, own]) => {
    const rated = own.filter((dish) => dish.rating !== null);
    return {
      name,
      slug: toSlug(name),
      path: `/kitchen/${encodeURIComponent(toSlug(name))}`,
      image: own[0].image,
      time: own[0].time,
      dishes: own,
      categories: groupByCategory(own),
      rating: rated.length ? rated.reduce((sum, dish) => sum + dish.rating, 0) / rated.length : null,
      reviewCount: own.reduce((sum, dish) => sum + dish.reviewCount, 0),
    };
  });
};

const words = (search) => search.trim().toLowerCase().split(/\s+/).filter(Boolean);
const matches = (search, ...texts) => {
  const searchable = texts.join(' ').toLowerCase();
  return words(search).every((word) => searchable.includes(word));
};

export const findDishes = (dishes, { category, search, sort, favorites }) => dishes
  .filter((dish) => (category === SAVED ? favorites.includes(dish.id) : !category || dish.category === category))
  .filter((dish) => matches(search, dish.name, dish.restaurant, dish.category, dish.tag ?? '', dish.description))
  .sort(SORTS[sort].compare);

export const findKitchens = (kitchens, search) => (
  words(search).length ? kitchens.filter((kitchen) => matches(search, kitchen.name, ...kitchen.categories.map(({ name }) => name))) : []
);
