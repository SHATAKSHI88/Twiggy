import { resolve } from 'node:path';
import { ROOT } from '../config.js';
import { connectDb, disconnectDb } from '../db.js';
import { signupInput } from '../schemas.js';
import { signup } from '../services/auth.js';
import { seedCatalog } from '../services/catalog-seed.js';
import { DomainError } from '../services/errors.js';

// Public demo account for reviewers, documented in the README.
async function demoUser() {
  const { email, password, profile } = signupInput.parse({
    email: 'demo@twiggy.example',
    password: 'twiggy-demo-2026',
    profile: { name: 'Demo', diet: 'veg', city: 'Bengaluru', budget: 500 },
  });
  try {
    await signup(email, password, profile);
  } catch (e) {
    if (!(e instanceof DomainError && e.code === 'EMAIL_TAKEN')) throw e;
  }
}

await connectDb();
try {
  const { expected, actual } = await seedCatalog(resolve(ROOT, 'data'));
  await demoUser();
  console.log('Seeded:', actual);
  if (expected.restaurants !== actual.restaurants || expected.dishes !== actual.dishes) {
    console.error('Count mismatch, expected:', expected);
    process.exitCode = 1;
  }
} finally {
  await disconnectDb();
}
