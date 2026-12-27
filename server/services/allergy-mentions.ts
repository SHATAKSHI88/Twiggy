import { allergenList } from '../schemas.js';

const HINDI: Record<string, string> = { moongphali: 'peanut', mungfali: 'peanut', doodh: 'dairy', anda: 'egg' };
const EXTRA: Record<string, string> = {
  prawns: 'prawn', groundnuts: 'groundnut',
  shrimp: 'shellfish', crab: 'shellfish', lobster: 'shellfish', cashew: 'tree_nut', cashews: 'tree_nut',
  almond: 'tree_nut', almonds: 'tree_nut', walnut: 'tree_nut', walnuts: 'tree_nut', pistachio: 'tree_nut',
};
const WORD =
  '(?:tree[ -]?nuts?|peanuts?|groundnuts?|dairy|milk|lactose|gluten|wheat|soya?|eggs?|shellfish|seafood|fish|prawns?|shrimp|crab|lobster|nuts?|cashews?|almonds?|walnuts?|pistachio|moongphali|mungfali|doodh|anda)';
const ANY = new RegExp(`\\b${WORD}\\b`, 'gi');
const NEGATED = new RegExp(
  `\\b(?:no|without|avoid(?:ing)?|can(?:no|')?t (?:eat|have)|don'?t (?:eat|have))\\s+(?:any\\s+)?${WORD}\\b(?:\\s*(?:,|or|and|&)\\s*(?:no\\s+)?${WORD}\\b)*`,
  'gi',
);
const FREE = new RegExp(`\\b${WORD}[ -]free\\b`, 'gi');
// Hinglish: "bina doodh", "moongphali nahi".
const HINGLISH = new RegExp(`\\bbina\\s+${WORD}\\b|\\b${WORD}\\s+(?:nahi|nahin|nhi|mat)\\b`, 'gi');
const ALLERGY = /allerg|intoleran|c[o]?eliac/i;

const normalise = (w: string) => {
  const key = w.toLowerCase().replace(/[ -]+/g, '_').replace(/^tree_?nuts?$/, 'tree_nut');
  return HINDI[key] ?? EXTRA[key] ?? key;
};

/** Finds allergens stated in a chat message. Errs on the side of blocking. */
export function allergyMentions(message: string) {
  const found: string[] = [];
  let unrecognised = false;
  for (const sentence of message.replace(/’/g, "'").split(/[.!?;\n]+/)) {
    if (ALLERGY.test(sentence)) {
      const words = sentence.match(ANY) ?? [];
      if (!words.length && !/\b(no|not|any) allerg/i.test(sentence)) unrecognised = true;
      found.push(...words);
    } else {
      for (const hit of [...(sentence.match(NEGATED) ?? []), ...(sentence.match(FREE) ?? []), ...(sentence.match(HINGLISH) ?? [])]) {
        found.push(...(hit.match(ANY) ?? []));
      }
    }
  }
  return { allergens: allergenList.parse(found.map(normalise)), unrecognised };
}
