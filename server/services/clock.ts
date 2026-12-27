let override: Date | null = null;

/** Time used for opening-hours checks only. Expiry and order status use the real clock. */
export const openingClock = () => override ?? new Date();

/** For the eval script ONLY. Never wire this to a request, env var or tool. */
export const setOpeningClockForEvals = (at: Date | null) => {
  override = at;
};
