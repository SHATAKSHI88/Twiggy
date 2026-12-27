import { Dish, Restaurant } from '../models/index.js';
import type { SearchInput } from '../schemas.js';
import { DomainError } from './errors.js';
import { travelMinutes } from './geo.js';
import { allergenNotice, effectiveAllergens, isAllowed } from './guardrails.js';
import { formatHours, isOpenNow } from './hours.js';
import { getProfile } from './profile.js';

type DishDoc = Awaited<ReturnType<typeof Dish.find>>[number];

const view = (d: DishDoc) => ({
  dishId: d._id,
  name: d.name,
  vegType: d.vegType,
  jainFriendly: d.jainFriendly,
  spiceLevel: d.spiceLevel,
  allergens: effectiveAllergens(d),
  price: d.price,
  prepMinutes: d.prepMinutes,
  rating: d.rating,
});

export async function search(userId: string, f: SearchInput) {
  const profile = await getProfile(userId);
  const home = profile.address.location.coordinates;
  const allergens = [...new Set([...profile.allergens, ...(f.excludeAllergens ?? [])])];
  const who = { diet: profile.diet, allergens };

  const restaurants = await Restaurant.find({
    city: profile.city,
    ...(f.cuisine && { cuisine: f.cuisine }),
    ...(f.minRating !== undefined && { rating: { $gte: f.minRating } }),
  });
  const dishes = await Dish.find({
    restaurantId: { $in: restaurants.map((r) => r._id) },
    ...(f.maxPrice !== undefined && { price: { $lte: f.maxPrice } }),
    ...(f.vegOnly && { vegType: 'veg' }),
    spiceLevel: { $gte: f.minSpice ?? 0, $lte: f.maxSpice ?? 5 },
  }).sort({ rating: -1, price: 1 });

  const query = f.query?.toLowerCase();
  let closedMatches = 0;
  const results = restaurants.flatMap((r) => {
    const travel = travelMinutes(r.location!.coordinates, home);
    const nameHit = query ? r.name.toLowerCase().includes(query) : true;
    const matching = dishes
      .filter((d) => d.restaurantId === r._id && isAllowed(who, d))
      .filter((d) => nameHit || d.name.toLowerCase().includes(query!))
      .filter((d) => f.maxEtaMinutes === undefined || d.prepMinutes + travel <= f.maxEtaMinutes);
    if (!matching.length) return [];
    const open = isOpenNow(r);
    if (!open) closedMatches++;
    if (!open && !f.includeClosed) return [];
    return {
      restaurantId: r._id,
      name: r.name,
      cuisine: r.cuisine,
      rating: r.rating,
      priceBand: r.priceBand,
      isOpen: open,
      etaMinutes: Math.min(...matching.map((d) => d.prepMinutes)) + travel,
      matchingDishes: matching
        .slice(0, 5)
        .map((d) => ({ ...view(d), etaMinutes: d.prepMinutes + travel })),
    };
  });
  results.sort((a, b) => b.rating - a.rating || a.etaMinutes - b.etaMinutes);

  return {
    city: profile.city,
    restaurants: results.slice(0, f.limit ?? 5),
    closedMatches,
    allergenNotice: allergenNotice(allergens),
  };
}

export async function menu(userId: string, restaurantId: string) {
  const profile = await getProfile(userId);
  const r = await Restaurant.findById(restaurantId);
  if (!r) throw new DomainError('RESTAURANT_NOT_FOUND', 'No such restaurant', 404);
  const all = await Dish.find({ restaurantId }).sort({ _id: 1 });
  const dishes = all.filter((d) => isAllowed(profile, d));
  return {
    restaurantId: r._id,
    name: r.name,
    cuisine: r.cuisine,
    rating: r.rating,
    isOpen: isOpenNow(r),
    deliverable: r.city === profile.city,
    openHours: formatHours(r),
    travelMinutes: travelMinutes(r.location!.coordinates, profile.address.location.coordinates),
    dishes: dishes.map(view),
    hiddenByProfile: all.length - dishes.length,
    allergenNotice: allergenNotice(profile.allergens),
  };
}
