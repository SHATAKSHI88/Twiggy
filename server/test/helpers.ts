import mongoose from 'mongoose';
import { resolve } from 'node:path';
import { ROOT } from '../config.js';
import { Dish, Restaurant } from '../models/index.js';
import { signupInput } from '../schemas.js';
import { createEvalUser, userIdForToken } from '../services/auth.js';
import { seedCatalog } from '../services/catalog-seed.js';

/** Uses a throwaway database whose name must contain "test"; it gets dropped. */
export async function setupDb() {
  const uri = process.env.MONGODB_URI_TEST;
  if (!uri) throw new Error('Set MONGODB_URI_TEST (a replica set, e.g. an Atlas test database)');
  await mongoose.connect(uri);
  if (!mongoose.connection.name.includes('test')) throw new Error('Test database name must contain "test"');
  await mongoose.connection.dropDatabase();
  await seedCatalog(resolve(ROOT, 'data'));
  // Always open, so tests don't depend on the time of day. Closed cases set isOpen.
  await Restaurant.updateMany({}, { opensAt: 0, closesAt: 0 });
}

export async function makeUser(profile: Record<string, unknown> = {}) {
  const parsed = signupInput.shape.profile.parse({ diet: 'nonveg', city: 'Bengaluru', ...profile });
  const { token } = await createEvalUser(parsed);
  return { token, userId: (await userIdForToken(token))! };
}

export const findDish = async (filter: object) => (await Dish.findOne(filter as never).sort({ _id: 1 }))!;
