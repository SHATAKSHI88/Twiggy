export const HIGH_VALUE_LIMIT = 2000;

export interface GuardedDish {
  name: string;
  vegType: 'veg' | 'egg' | 'nonveg';
  jainFriendly: boolean;
  allergens: readonly string[];
}
export interface Restrictions {
  diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
  allergens: readonly string[];
}

export const effectiveAllergens = (dish: GuardedDish): string[] => [...dish.allergens];
export const isAllowed = (_who: Restrictions, _dish: GuardedDish) => true;
export const assertAllowed = (_who: Restrictions, _dish: GuardedDish) => {};
export const allergenNotice = (_allergens: readonly string[]): string | undefined => undefined;
