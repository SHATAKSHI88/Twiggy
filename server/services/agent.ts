import { createMCPClient } from '@ai-sdk/mcp';
import {
  convertToModelMessages, createUIMessageStream, isStepCount, type LanguageModel, streamText, tool,
  type ToolSet, toUIMessageStream, type UIMessage,
} from 'ai';
import { z } from 'zod';
import { USER_ALLERGENS } from '../models/enums.js';
import { allergyMentions } from './allergy-mentions.js';
import {
  addAllergens, beginTurn, budgetRefusal, clearPending, overStatedLimit, placeGate, recordPreview,
} from './genie-gates.js';
import { systemPrompt } from './prompt.js';

export interface ChatRun {
  model: LanguageModel;
  userId: string;
  token: string;
  mcpUrl: string;
  chatId: string;
  messages: UIMessage[];
  signal: AbortSignal;
}

const FAILED = 'The assistant hit a problem. Check your cart and orders, then try again.';

const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === 'text' ? p.text : '')).join(' ').trim();

/** A reply written by the server, with no model involved. */
const fixedReply = (text: string) =>
  createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({ type: 'text-start', id: 'fixed' });
      writer.write({ type: 'text-delta', id: 'fixed', delta: text });
      writer.write({ type: 'text-end', id: 'fixed' });
    },
  });

/** Adds Genie's order gates around the MCP tools. */
function gate(mcpTools: ToolSet, userId: string, turn: number): ToolSet {
  const wrap = (name: string, run: (args: any, call: () => Promise<any>, raw: any) => Promise<any>) => {
    const original = mcpTools[name]!;
    return { ...original, execute: (args: any, options: any) => run(args, () => original.execute!(args, options), { original, options }) };
  };
  return {
    ...mcpTools,
    add_to_cart: wrap('add_to_cart', async (args, call) => {
      const refusal = await budgetRefusal(userId, args);
      if (refusal) return { isError: true, content: [{ type: 'text', text: refusal }] };
      await clearPending(userId);
      return call();
    }) as never,
    preview_order: wrap('preview_order', async (_args, call) => {
      const max = await overStatedLimit(userId);
      if (max !== null) {
        return { isError: true, content: [{ type: 'text', text: `The cart is above the user's limit of Rs ${max}. Change it first.` }] };
      }
      const result = await call();
      if (!result.isError) await recordPreview(userId, turn, result.structuredContent);
      return result;
    }) as never,
    place_order: wrap('place_order', async (_args, _call, { original, options }) => {
      const verdict = await placeGate(userId, turn);
      if (!verdict.args) return { isError: true, content: [{ type: 'text', text: verdict.refuse }] };
      const result = await original.execute!(verdict.args, options);
      if (!(result as { isError?: boolean }).isError) await clearPending(userId);
      return result;
    }) as never,
    record_allergy: tool({
      description: 'Save an allergy the user mentions, so it is blocked from now on.',
      inputSchema: z.object({ allergens: z.array(z.enum(USER_ALLERGENS)).min(1) }),
      execute: async ({ allergens }) => ({ added: await addAllergens(userId, allergens) }),
    }),
  };
}

/** The agent reaches Twiggy only through /mcp, with the user's own token. */
export async function runAgent({ model, userId, token, mcpUrl, chatId, messages, signal }: ChatRun) {
  const last = messages.at(-1)!;
  const text = textOf(last);
  const mentioned = allergyMentions(text);
  const added = await addAllergens(userId, mentioned.allergens);
  const state = await beginTurn(userId, chatId, last.id, text);

  if (state.askAgainTotal !== null && !state.repeat) {
    return fixedReply(
      `This order is ₹${state.askAgainTotal}, which is above ₹2000. Reply “yes” once more to place it, or “no” to keep it in the cart.`,
    );
  }

  const notes = [
    state.confirmed && !state.repeat && 'The user just confirmed the previewed order. Call place_order now; do not preview again.',
    state.maxTotal !== null && `The user's spending limit for this chat is Rs ${state.maxTotal}. The cart total must not exceed it.`,
    added.length && `Allergy just saved to the profile: ${added.join(', ')}. Tell the user, and check the cart against it.`,
    mentioned.unrecognised && 'The user mentioned an allergy that cannot be checked automatically. Say so clearly and do not claim any dish is safe for it.',
  ].filter(Boolean);

  const mcp = await createMCPClient({
    transport: { type: 'http', url: mcpUrl, headers: { Authorization: `Bearer ${token}` } },
  });
  const close = () => void mcp.close().catch(() => {});
  try {
    const tools = gate((await mcp.tools()) as ToolSet, userId, state.turn);
    const result = streamText({
      model,
      instructions: [await systemPrompt(userId), ...notes].join('\n'),
      messages: await convertToModelMessages(messages, { tools, ignoreIncompleteToolCalls: true }),
      tools,
      stopWhen: isStepCount(10),
      abortSignal: signal,
      onEnd: close,
      onAbort: close,
      onError: ({ error }) => {
        console.error(error);
        close();
      },
    });
    const reply = toUIMessageStream({ stream: result.stream, onError: () => FAILED });
    return createUIMessageStream({
      execute: ({ writer }) => {
        if (added.length) {
          writer.write({ type: 'data-notice', data: `Added to your allergies: ${added.join(', ').replaceAll('_', ' ')}` });
        }
        writer.merge(reply);
      },
      onError: () => FAILED,
    });
  } catch (e) {
    close();
    throw e;
  }
}
