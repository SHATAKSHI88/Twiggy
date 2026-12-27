import { resolve } from 'node:path';
import { ROOT } from '../config.js';
import { connectDb, disconnectDb } from '../db.js';
import { seedCatalog } from '../services/catalog-seed.js';

await connectDb();
try {
  const { expected, actual } = await seedCatalog(resolve(ROOT, 'data'));
  console.log('Seeded:', actual);
  if (expected.restaurants !== actual.restaurants || expected.dishes !== actual.dishes) {
    console.error('Count mismatch, expected:', expected);
    process.exitCode = 1;
  }
} finally {
  await disconnectDb();
}
