import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Repo root: the nearest parent holding .env.example (works from source and dist).
function findRoot(dir: string): string {
  if (existsSync(resolve(dir, '.env.example'))) return dir;
  const parent = resolve(dir, '..');
  if (parent === dir) throw new Error('Repo root not found');
  return findRoot(parent);
}

export const ROOT = findRoot(import.meta.dirname);

const envFile = resolve(ROOT, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const PORT = Number(process.env.PORT ?? 3000);

export function mongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set (see .env.example)');
  return uri;
}
