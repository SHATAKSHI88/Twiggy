import { type City, Restaurant } from '../models/index.js';
import { DomainError } from './errors.js';

const SPEED_KMH = 20;
export type LngLat = [number, number];

const cache = new Map<string, LngLat>();

/** City location = average of its restaurants. */
export async function cityCentre(city: string): Promise<LngLat> {
  const hit = cache.get(city);
  if (hit) return hit;
  const all = await Restaurant.find({ city: city as City }, { location: 1 }).lean();
  if (!all.length) throw new DomainError('CATALOG_EMPTY', `No restaurants seeded for ${city}`, 500);
  const sum = all.reduce<LngLat>(
    (a, r) => [a[0] + r.location.coordinates[0]!, a[1] + r.location.coordinates[1]!],
    [0, 0],
  );
  const centre: LngLat = [sum[0] / all.length, sum[1] / all.length];
  cache.set(city, centre);
  return centre;
}

export function distanceKm([lng1, lat1]: number[], [lng2, lat2]: number[]): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2! - lat1!) / 2) ** 2 +
    Math.cos(rad(lat1!)) * Math.cos(rad(lat2!)) * Math.sin(rad(lng2! - lng1!) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

export const travelMinutes = (from: number[], to: number[]) =>
  Math.ceil((distanceKm(from, to) / SPEED_KMH) * 60);
