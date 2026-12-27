import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import {
  ALLERGENS, Cart, CITIES, Confirmation, CUISINES, Dish, Order, Restaurant, Token, User, VEG_TYPES,
} from '../models/index.js';

const hours = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/)
  .transform((s) => {
    const [opensAt, closesAt] = s.split('-').map((t) => {
      const [h, m] = t.split(':').map(Number);
      return h! * 60 + m!;
    });
    return { opensAt: opensAt!, closesAt: closesAt! };
  });

// Strict parsing: an unknown allergen or veg type must stop the seed, not slip through.
const restaurantRow = z.strictObject({
  id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  city: z.enum(CITIES),
  cuisine: z.enum(CUISINES),
  description: z.string(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  rating: z.number().min(0).max(5),
  open_hours: hours,
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const dishRow = z.strictObject({
  id: z.string().regex(/^D\d{4}$/),
  restaurant_id: z.string(),
  name: z.string().min(1),
  veg_type: z.enum(VEG_TYPES),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.enum(ALLERGENS)),
  price: z.number().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

async function load<T>(dir: string, file: string, row: z.ZodType<T>): Promise<T[]> {
  return z.array(row).parse(JSON.parse(await readFile(resolve(dir, file), 'utf8')));
}

export async function seedCatalog(dataDir: string) {
  const restaurants = await load(dataDir, 'restaurants.json', restaurantRow);
  const dishes = await load(dataDir, 'dishes.json', dishRow);
  const byId = new Map(restaurants.map((r) => [r.id, r]));

  const restaurantDocs = restaurants.map((r) => ({
    _id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    description: r.description,
    location: { type: 'Point' as const, coordinates: [r.lng, r.lat] },
    rating: r.rating,
    ...r.open_hours,
    isOpen: r.is_open,
    priceBand: r.price_band,
  }));

  const dishDocs = dishes.map((d) => {
    const r = byId.get(d.restaurant_id);
    if (!r) throw new Error(`${d.id}: unknown restaurant ${d.restaurant_id}`);
    return {
      _id: d.id,
      restaurantId: d.restaurant_id,
      city: r.city,
      cuisine: r.cuisine,
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level,
      allergens: d.allergens,
      price: d.price,
      prepMinutes: d.prep_minutes,
      rating: d.rating,
    };
  });

  for (const m of [User, Token, Restaurant, Dish, Cart, Confirmation, Order]) await m.createIndexes();

  // Upsert by dataset id, then drop catalog rows no longer in the dataset. User data is untouched.
  await Restaurant.bulkWrite(
    restaurantDocs.map((doc) => ({
      replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true },
    })),
  );
  await Restaurant.deleteMany({ _id: { $nin: restaurantDocs.map((d) => d._id) } });
  await Dish.bulkWrite(
    dishDocs.map((doc) => ({
      replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true },
    })),
  );
  await Dish.deleteMany({ _id: { $nin: dishDocs.map((d) => d._id) } });

  return {
    expected: { restaurants: restaurantDocs.length, dishes: dishDocs.length },
    actual: {
      restaurants: await Restaurant.countDocuments(),
      dishes: await Dish.countDocuments(),
    },
  };
}
