// Deliberately strict: every word must be on the list, so "yes but change it" is not a yes.
const CORE = ['yes', 'yeah', 'yep', 'yup', 'sure', 'confirm', 'confirmed', 'haan', 'haanji', 'haa', 'हाँ', 'हां'];
const PHRASE = /\b(place (it|the order|order|my order)|go ahead|do it|kar do|order kar do)\b/;
const FILLER = ['ok', 'okay', 'please', 'pls', 'place', 'it', 'the', 'my', 'order', 'go', 'ahead', 'do', 'kar', 'ji', 'karo', 'kardo', 'dijiye', 'bhej'];

export function isAffirmative(message: string) {
  if (message.includes('?')) return false;
  const text = message.toLowerCase().replace(/[.,!]/g, ' ').trim();
  const words = text.split(/\s+/);
  return (
    words.length <= 8 &&
    words.every((w) => CORE.includes(w) || FILLER.includes(w)) &&
    (words.some((w) => CORE.includes(w)) || PHRASE.test(words.join(' ')))
  );
}
