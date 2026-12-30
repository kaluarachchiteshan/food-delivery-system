export const ALL = 'All dishes';
export const SAVED = 'Saved';

// Used until GET /api/menu answers; the server's values replace these.
export const DEFAULT_PRICING = { freeDeliveryAt: 10500, deliveryFee: 897, taxRate: 0.08 };

// Preferred order; a category that is new on the menu is added after these.
const CATEGORY_ORDER = ['Pizza', 'Burgers', 'Pasta', 'Comfort food', 'Healthy', 'Breakfast'];

const minutes = (food) => Number.parseInt(food.time, 10) || Infinity;

export const SORTS = {
  recommended: { label: 'Recommended', compare: () => 0 },
  rating: { label: 'Top rated', compare: (a, b) => b.rating - a.rating },
  fastest: { label: 'Fastest', compare: (a, b) => minutes(a) - minutes(b) },
  cheapest: { label: 'Price: low to high', compare: (a, b) => a.price - b.price },
  priciest: { label: 'Price: high to low', compare: (a, b) => b.price - a.price },
};

// Categories on the menu, each with the photo of its first dish.
export const listCategories = (dishes) => {
  const photos = new Map();
  for (const dish of dishes) if (!photos.has(dish.category)) photos.set(dish.category, dish.image);
  const names = [
    ...CATEGORY_ORDER.filter((name) => photos.has(name)),
    ...[...photos.keys()].filter((name) => !CATEGORY_ORDER.includes(name)),
  ];
  return names.map((name) => ({ name, image: photos.get(name) }));
};

// One entry per restaurant, built from the menu so the two never disagree.
export const listKitchens = (dishes) => {
  const kitchens = new Map();
  for (const dish of dishes) {
    const kitchen = kitchens.get(dish.restaurant);
    if (kitchen) kitchen.dishes.push(dish);
    else kitchens.set(dish.restaurant, { name: dish.restaurant, cuisine: dish.category, image: dish.image, time: dish.time, dishes: [dish] });
  }
  return [...kitchens.values()].map((kitchen) => ({
    ...kitchen,
    rating: kitchen.dishes.reduce((sum, dish) => sum + dish.rating, 0) / kitchen.dishes.length,
  }));
};

export const filterDishes = (dishes, { category, kitchen, search, sort, favorites }) => {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return dishes.filter((dish) => {
    if (kitchen && dish.restaurant !== kitchen) return false;
    if (category === SAVED ? !favorites.includes(dish.id) : category !== ALL && dish.category !== category) return false;
    const searchable = `${dish.name} ${dish.restaurant} ${dish.category} ${dish.tag} ${dish.description}`.toLowerCase();
    return words.every((word) => searchable.includes(word));
  }).sort(SORTS[sort].compare);
};
