import { openingClock } from './clock.js';

export function istMinutes(at: Date) {
  return (at.getUTCHours() * 60 + at.getUTCMinutes() + 330) % 1440;
}

/** closesAt <= opensAt means the window runs past midnight. */
export function withinHours(opensAt: number, closesAt: number, at: Date) {
  const t = istMinutes(at);
  return opensAt < closesAt ? t >= opensAt && t < closesAt : t >= opensAt || t < closesAt;
}

export const isOpenNow = (r: { isOpen: boolean; opensAt: number; closesAt: number }) =>
  r.isOpen && withinHours(r.opensAt, r.closesAt, openingClock());

export const formatHours = (r: { opensAt: number; closesAt: number }) =>
  [r.opensAt, r.closesAt]
    .map((m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
    .join('-');
