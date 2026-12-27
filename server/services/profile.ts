import { User } from '../models/index.js';
import type { ProfileInput, ProfileUpdate } from '../schemas.js';
import { DomainError } from './errors.js';
import { cityCentre, distanceKm } from './geo.js';

const MAX_KM_FROM_CITY = 50;

export async function buildAddress(city: string, input?: ProfileInput['address']) {
  const centre = await cityCentre(city);
  const coordinates =
    input?.lat !== undefined && input.lng !== undefined ? [input.lng, input.lat] : centre;
  if (distanceKm(coordinates, centre) > MAX_KM_FROM_CITY) {
    throw new DomainError('ADDRESS_OUTSIDE_CITY', `Address is too far from ${city}`);
  }
  return {
    line: input?.line ?? `City centre, ${city}`,
    location: { type: 'Point' as const, coordinates },
  };
}

export async function getProfile(userId: string) {
  const user = await User.findById(userId).lean();
  if (!user) throw new DomainError('USER_NOT_FOUND', 'User not found', 404);
  const p = user.profile;
  return {
    name: p.name ?? undefined,
    diet: p.diet,
    allergens: [...p.allergens],
    city: p.city,
    address: p.address!,
    budget: p.budget ?? null,
  };
}
export type Profile = Awaited<ReturnType<typeof getProfile>>;

export async function updateProfile(userId: string, patch: ProfileUpdate) {
  const current = await getProfile(userId);
  const city = patch.city ?? current.city;
  // A new city invalidates the old address.
  const address =
    patch.address || city !== current.city
      ? await buildAddress(city, patch.address)
      : current.address;
  await User.updateOne(
    { _id: userId },
    { profile: { ...current, ...patch, city, address, budget: patch.budget ?? current.budget ?? undefined } },
    { runValidators: true },
  );
  return getProfile(userId);
}
