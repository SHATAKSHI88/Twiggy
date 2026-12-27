const AMOUNT = '(?:₹|rs\\.?|inr)?\\s*(\\d[\\d,]*)(?![\\d,])';
// Not a price: "within 30 minutes", "under 5 km", "below 4 stars".
const NOT_UNIT = '(?!\\s*(?:-\\s*)?(?:min|mins|minutes?|hrs?|hours?|km|kms|stars?|people|persons?)\\b)';
const PATTERNS = [
  new RegExp(`\\b(?:under|below|less than|within|max(?:imum)?(?: of)?|up ?to|not more than|budget(?: is| of)?)\\s*${AMOUNT}${NOT_UNIT}`, 'i'),
  new RegExp(`${AMOUNT}\\s*(?:budget\\b|or less\\b|se kam\\b|ke andar\\b|(?:rupaye|rupees) (?:ke andar|se kam|tak)\\b|tak\\b)`, 'i'),
];

/** A spending limit typed in chat, in rupees, or null. */
export function budgetMention(message: string): number | null {
  for (const pattern of PATTERNS) {
    const hit = message.match(pattern);
    if (hit) return Number(hit[1]!.replaceAll(',', ''));
  }
  return null;
}
