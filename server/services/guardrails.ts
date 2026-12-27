import { DomainError } from './errors.js';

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

// Dataset tags can be incomplete, so obvious dish names count too.
const NAME_ALLERGENS: [string, RegExp][] = [
  ['dairy', /\b(paneer|butter|curd|cheese|cream|malai|ghee|lassi|rasmalai|makhani|custard|kheer)\b/i],
  ['fish', /\b(fish|prawns?)\b/i],
  ['shellfish', /\b(prawns?|shrimps?|crab|lobster)\b/i],
  ['egg', /\begg\b/i],
  ['peanut', /\bpeanuts?\b/i],
  ['tree_nut', /\b(cashew|kaju|almond|badam|pista|pistachio|walnut)\b/i],
  ['gluten', /\b(wheat|naan|roti|paratha|bhature|noodles|bread|pav|puri|brownie)\b/i],
  ['soy', /\b(soy|soya|tofu)\b/i],
];
const NOT_JAIN = /onion|garlic|aloo|potato/i;

export function effectiveAllergens(dish: GuardedDish): string[] {
  const fromName = NAME_ALLERGENS.filter(([, re]) => re.test(dish.name)).map(([a]) => a);
  return [...new Set([...dish.allergens, ...fromName])];
}

export function violations(who: Restrictions, dish: GuardedDish): string[] {
  const has = effectiveAllergens(dish);
  const found = who.allergens.filter((a) => has.includes(a)).map((a) => `contains ${a}`);
  const eggless = who.diet === 'veg' || who.diet === 'jain';
  const dietOk =
    who.diet === 'nonveg' ||
    (who.diet === 'eggetarian' && dish.vegType !== 'nonveg') ||
    (eggless && dish.vegType === 'veg' && !has.includes('egg'));
  const jainOk = who.diet !== 'jain' || (dish.jainFriendly && !NOT_JAIN.test(dish.name));
  if (!dietOk || !jainOk) found.push(`is not ${who.diet}`);
  return found;
}

export const isAllowed = (who: Restrictions, dish: GuardedDish) => violations(who, dish).length === 0;

export function assertAllowed(who: Restrictions, dish: GuardedDish) {
  const found = violations(who, dish);
  if (found.length) {
    throw new DomainError('PROFILE_VIOLATION', `${dish.name} ${found.join(', ')}`, 422);
  }
}

export const allergenNotice = (allergens: readonly string[]) =>
  allergens.length
    ? `Allergen data may be incomplete (${allergens.join(', ')}). Confirm with the restaurant if the allergy is serious.`
    : undefined;
