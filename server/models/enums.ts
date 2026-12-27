export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'] as const;
export const CUISINES = [
  'South Indian', 'North Indian', 'Chinese', 'Street Food',
  'Healthy', 'Seafood', 'Biryani', 'Desserts',
] as const;
export const ALLERGENS = ['dairy', 'gluten', 'soy', 'peanut', 'tree_nut', 'egg', 'shellfish'] as const;
export const VEG_TYPES = ['veg', 'egg', 'nonveg'] as const;
export const DIETS = ['veg', 'jain', 'eggetarian', 'nonveg'] as const;
export const ORDER_STATUSES = [
  'PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED',
] as const;
// Users may also list fish; dishes are matched to it by name.
export const USER_ALLERGENS = [...ALLERGENS, 'fish'] as const;
export type City = (typeof CITIES)[number];
