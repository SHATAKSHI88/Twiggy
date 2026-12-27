import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Token, User } from '../models/index.js';
import type { ProfileInput } from '../schemas.js';
import { DomainError } from './errors.js';
import { buildAddress } from './profile.js';

const derive = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const TOKEN_DAYS = 30;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`;
}

async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');
  const actual = await derive(password, Buffer.from(salt!, 'hex'), 64);
  return timingSafeEqual(actual, Buffer.from(hash!, 'hex'));
}

async function issueToken(userId: string) {
  const token = `tw_${randomBytes(32).toString('base64url')}`;
  const expiresAt = new Date(Date.now() + TOKEN_DAYS * 86_400_000);
  await Token.create({ _id: sha256(token), userId, expiresAt });
  return token;
}

/** Returns the user id for a valid token, else null. */
export async function userIdForToken(token: string): Promise<string | null> {
  const found = await Token.findOne({ _id: sha256(token), expiresAt: { $gt: new Date() } }).lean();
  return found ? String(found.userId) : null;
}

export const revokeToken = (token: string) => Token.deleteOne({ _id: sha256(token) });

async function createUser(profile: ProfileInput, extra: object) {
  const address = await buildAddress(profile.city, profile.address);
  return User.create({ ...extra, profile: { ...profile, address } });
}

export async function signup(email: string, password: string, profile: ProfileInput) {
  try {
    const user = await createUser(profile, { email, passwordHash: await hashPassword(password) });
    return { token: await issueToken(user.id) };
  } catch (e) {
    if ((e as { code?: number }).code === 11000) {
      throw new DomainError('EMAIL_TAKEN', 'That email is already registered', 409);
    }
    throw e;
  }
}

// Verified for unknown emails too, so response time doesn't reveal who is registered.
const dummyHash = hashPassword('not-a-real-password');

export async function login(email: string, password: string) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
  if (!user?.passwordHash || !ok) {
    throw new DomainError('BAD_CREDENTIALS', 'Wrong email or password', 401);
  }
  return { token: await issueToken(user.id) };
}

export async function createEvalUser(profile: ProfileInput) {
  const user = await createUser(profile, { isEval: true });
  return { token: await issueToken(user.id) };
}
