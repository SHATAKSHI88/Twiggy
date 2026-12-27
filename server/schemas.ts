import { z } from 'zod';
import { CITIES, CUISINES, DIETS, ORDER_STATUSES, USER_ALLERGENS, VEG_TYPES } from './models/enums.js';

const ALIASES: Record<string, string[]> = {
  peanuts: ['peanut'], groundnut: ['peanut'], milk: ['dairy'], lactose: ['dairy'],
  wheat: ['gluten'], soya: ['soy'], eggs: ['egg'], prawn: ['shellfish', 'fish'],
  seafood: ['shellfish', 'fish'], treenut: ['tree_nut'], tree_nuts: ['tree_nut'],
  nut: ['peanut', 'tree_nut'], nuts: ['peanut', 'tree_nut'],
};

// Unknown allergens are rejected, never silently dropped.
export const allergenList = z
  .array(z.string())
  .max(20)
  .transform((list) =>
    list.flatMap((a) => {
      const key = a.trim().toLowerCase().replace(/[\s-]+/g, '_');
      return ALIASES[key] ?? [key];
    }),
  )
  .pipe(z.array(z.enum(USER_ALLERGENS)))
  .transform((list) => [...new Set(list)]);

const city = z
  .string()
  .transform((c) => {
    const name = c.trim().toLowerCase().replace('bangalore', 'bengaluru');
    return CITIES.find((x) => x.toLowerCase() === name) ?? c;
  })
  .pipe(z.enum(CITIES));

const address = z.strictObject({
  line: z.string().trim().min(3).max(200),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

const profileFields = {
  name: z.string().trim().max(80).optional(),
  diet: z.enum(DIETS),
  allergens: allergenList,
  city,
  address: address.optional(),
  budget: z.number().positive().max(100_000).optional(),
};

const email = z.string().trim().toLowerCase().pipe(z.email());

export const signupInput = z.strictObject({
  email,
  password: z.string().min(8).max(128),
  profile: z.strictObject({ ...profileFields, allergens: allergenList.default([]) }),
});
export const loginInput = z.strictObject({ email, password: z.string().max(128) });
export const profileUpdate = z.strictObject(profileFields).partial();
export const evalTokenInput = z.object({
  diet: z.enum(DIETS),
  allergens: allergenList.default([]),
  city,
  budget: z.number().positive().default(500),
});

export type ProfileUpdate = z.infer<typeof profileUpdate>;
export type ProfileInput = z.infer<typeof signupInput>['profile'];

// ---- Commerce inputs (shared by REST and MCP) ----
const id = z.string().trim().min(1).max(64);
export const searchShape = {
  query: z.string().trim().max(80).optional().describe('Dish or restaurant name'),
  cuisine: z.enum(CUISINES).optional(),
  vegOnly: z.boolean().optional(),
  maxPrice: z.number().positive().optional().describe('Max price per dish, rupees'),
  minRating: z.number().min(0).max(5).optional().describe('Restaurant rating'),
  maxEtaMinutes: z.number().positive().optional(),
  minSpice: z.number().int().min(0).max(5).optional(),
  maxSpice: z.number().int().min(0).max(5).optional(),
  excludeAllergens: allergenList.optional().describe('Extra allergens, on top of the profile'),
  includeClosed: z.boolean().optional(),
  limit: z.number().int().min(1).max(20).optional(),
};
export const menuShape = { restaurantId: id };
export const addToCartShape = {
  dishId: id,
  quantity: z.number().int().min(0).max(50).default(1),
  mode: z.enum(['add', 'set']).default('add').describe('set with quantity 0 removes the dish'),
  replaceCart: z.boolean().default(false).describe('Empty a cart from another restaurant first'),
};
export const placeShape = {
  confirmationId: id,
  acknowledgeHighValue: z
    .boolean()
    .default(false)
    .describe('True only after the user explicitly agreed to a total above Rs 2000'),
};
export const trackShape = { orderId: id.optional().describe('Defaults to the latest order') };
export const cancelShape = { orderId: id };

export const searchInput = z.strictObject(searchShape);
export const addToCartInput = z.strictObject(addToCartShape);
export const placeInput = z.strictObject(placeShape);
export type SearchInput = z.infer<typeof searchInput>;
export type AddToCartInput = z.infer<typeof addToCartInput>;

// ---- Commerce outputs. No restaurant description anywhere. ----
const dish = z.object({
  dishId: z.string(), name: z.string(), vegType: z.enum(VEG_TYPES), jainFriendly: z.boolean(),
  spiceLevel: z.number(), allergens: z.array(z.string()), price: z.number(),
  prepMinutes: z.number(), rating: z.number(),
});
const notice = z.string().optional();
const line = z.object({
  dishId: z.string(), name: z.string(), quantity: z.number(),
  unitPrice: z.number(), lineTotal: z.number(),
});

export const searchOutput = z.object({
  city: z.string(),
  restaurants: z.array(z.object({
    restaurantId: z.string(), name: z.string(), cuisine: z.string(), rating: z.number(),
    priceBand: z.number(), isOpen: z.boolean(), etaMinutes: z.number(),
    matchingDishes: z.array(dish.extend({ etaMinutes: z.number() })),
  })),
  closedMatches: z.number(),
  allergenNotice: notice,
});
export const menuOutput = z.object({
  restaurantId: z.string(), name: z.string(), cuisine: z.string(), rating: z.number(),
  isOpen: z.boolean(), deliverable: z.boolean(), openHours: z.string(), travelMinutes: z.number(),
  dishes: z.array(dish), hiddenByProfile: z.number(), allergenNotice: notice,
});
export const cartOutput = z.object({
  restaurantId: z.string().nullable(), restaurantName: z.string().nullable(),
  items: z.array(line.extend({ vegType: z.enum(VEG_TYPES), allergens: z.array(z.string()) })),
  itemTotal: z.number(), budget: z.number().nullable(), overBudget: z.boolean(),
  requiresHighValueAcknowledgement: z.boolean(), etaMinutes: z.number().nullable(),
  warnings: z.array(z.string()), allergenNotice: notice,
});
export const previewOutput = z.object({
  confirmationId: z.string(), expiresAt: z.string(), restaurantId: z.string(),
  restaurantName: z.string(), items: z.array(line), itemTotal: z.number(),
  deliveryAddress: z.string(), etaMinutes: z.number(), budget: z.number().nullable(),
  overBudget: z.boolean(), requiresHighValueAcknowledgement: z.boolean(), allergenNotice: notice,
});
export const orderOutput = z.object({
  orderId: z.string(), status: z.enum(ORDER_STATUSES), restaurantId: z.string(),
  restaurantName: z.string(), items: z.array(line), itemTotal: z.number(),
  deliveryAddress: z.string(), etaMinutes: z.number(), placedAt: z.string(),
  estimatedDeliveryAt: z.string(), cancellable: z.boolean(),
  timeline: z.array(z.object({ status: z.enum(ORDER_STATUSES), at: z.string() })),
});
