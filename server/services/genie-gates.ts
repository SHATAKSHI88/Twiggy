import { ChatState } from '../models/index.js';
import { budgetMention } from './budget-mentions.js';
import { viewCart } from './cart.js';
import { isAffirmative } from './confirm-words.js';
import { getProfile, updateProfile } from './profile.js';
import { Dish } from '../models/index.js';
import type { ProfileUpdate } from '../schemas.js';

/** Counts the user's message as a turn and updates what it confirms. */
export async function beginTurn(userId: string, chatId: string, messageId: string, text: string) {
  const state = await ChatState.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId } },
    { upsert: true, returnDocument: 'after' },
  );
  // A resent request must not count as another "yes".
  const repeat = state.chatId === chatId && state.lastMessageId === messageId;
  if (!repeat) {
    if (state.chatId !== chatId) {
      state.pending = null;
      state.maxTotal = null;
    }
    state.maxTotal = budgetMention(text) ?? state.maxTotal;
    state.chatId = chatId;
    state.lastMessageId = messageId;
    state.turn += 1;
    const p = state.pending;
    if (p && p.liveTurn === state.turn - 1 && isAffirmative(text)) {
      p.yes += 1;
      p.liveTurn = state.turn;
    } else {
      state.pending = null;
    }
    await state.save();
  }
  const p = state.pending;
  return {
    turn: state.turn,
    repeat,
    maxTotal: state.maxTotal,
    askAgainTotal: p && p.highValue && p.yes === 1 ? p.total : null,
    confirmed: !!p && p.yes >= (p.highValue ? 2 : 1),
  };
}

export async function recordPreview(
  userId: string,
  turn: number,
  preview: { confirmationId: string; itemTotal: number; requiresHighValueAcknowledgement: boolean },
) {
  await ChatState.updateOne(
    { userId, turn },
    {
      pending: {
        confirmationId: preview.confirmationId, previewTurn: turn, liveTurn: turn,
        total: preview.itemTotal, highValue: preview.requiresHighValueAcknowledgement, yes: 0,
      },
    },
  );
}

/** Why this cart change would break the limit stated in chat, or null if it is fine. */
export async function budgetRefusal(
  userId: string,
  change: { dishId: string; quantity?: number; mode?: 'add' | 'set'; replaceCart?: boolean },
) {
  const max = (await ChatState.findOne({ userId }))?.maxTotal;
  if (max == null) return null;
  const dish = await Dish.findById(change.dishId);
  if (!dish) return null; // add_to_cart reports unknown dishes itself
  const cart = await viewCart(userId);
  const old = change.replaceCart ? 0 : (cart.items.find((i) => i.dishId === change.dishId)?.quantity ?? 0);
  const quantity = change.quantity ?? 1;
  const next = change.mode === 'set' ? quantity : old + quantity;
  const before = change.replaceCart ? 0 : cart.itemTotal;
  const total = before + dish.price * (next - old);
  // Reducing an over-limit cart is always allowed.
  if (total <= max || total <= cart.itemTotal && next < old) return null;
  return `Not added: the total would be Rs ${total}, above the user's limit of Rs ${max}. Pick something cheaper or fewer, or ask the user for a new limit.`;
}

/** The stated limit, if the cart is now above it. */
export async function overStatedLimit(userId: string) {
  const max = (await ChatState.findOne({ userId }))?.maxTotal;
  return max != null && (await viewCart(userId)).itemTotal > max ? max : null;
}

export const clearPending = (userId: string) => ChatState.updateOne({ userId }, { pending: null });

/** The only source of place_order arguments for Genie; the model's own are ignored. */
export async function placeGate(userId: string, turn: number) {
  const p = (await ChatState.findOne({ userId, turn }))?.pending;
  if (!p) return { refuse: 'No confirmed preview. Call preview_order, show it, and wait for the user to reply yes.' };
  if (p.previewTurn >= turn) return { refuse: 'This preview is new. Show it and wait for the user to reply yes.' };
  if (p.liveTurn !== turn || p.yes < (p.highValue ? 2 : 1)) {
    return {
      refuse: p.highValue
        ? `The total is above Rs 2000. Ask the user to reply yes once more to confirm Rs ${p.total}.`
        : 'The user has not said yes to this preview.',
    };
  }
  return { args: { confirmationId: p.confirmationId, acknowledgeHighValue: p.highValue } };
}

/** Allergies are only ever added from chat. Removing one is done on the profile screen. */
export async function addAllergens(userId: string, allergens: string[]) {
  const profile = await getProfile(userId);
  const fresh = allergens.filter((a) => !(profile.allergens as string[]).includes(a));
  if (fresh.length) {
    await updateProfile(userId, {
      allergens: [...profile.allergens, ...fresh] as ProfileUpdate['allergens'],
    });
    await clearPending(userId);
  }
  return fresh;
}
