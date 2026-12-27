/** Starter requests that match the time of day. */
export function suggestionsFor(hour: number) {
  if (hour >= 5 && hour < 11) return ['A light breakfast', 'Something south indian for breakfast'];
  if (hour >= 11 && hour < 16) return ['A light lunch', 'Lunch under ₹300'];
  if (hour >= 16 && hour < 19) return ['An evening snack under ₹200', 'Something sweet'];
  if (hour >= 19 && hour < 23) return ['Something spicy under ₹300 for dinner', 'Dinner for two'];
  return ['A late night bite that arrives fast', 'Something sweet'];
}
