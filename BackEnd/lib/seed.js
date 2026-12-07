const Dish = require('../models/Dish');
const menu = require('../data/menu');

// Inserts or updates every dish in data/menu.js, matched by slug.
// Safe to run on every start: existing dishes are updated, none are duplicated.
const seedMenu = async () => {
  const operations = menu.map((dish, index) => ({
    updateOne: {
      filter: { slug: dish.slug },
      update: { $set: { ...dish, sortOrder: index, available: true } },
      upsert: true,
    },
  }));
  const result = await Dish.bulkWrite(operations);
  return { inserted: result.upsertedCount, updated: result.modifiedCount, total: menu.length };
};

module.exports = { seedMenu };
