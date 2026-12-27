import { z } from 'zod';
import { CITIES, DIETS, USER_ALLERGENS } from './models/enums.js';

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
