import { createMCPClient } from '@ai-sdk/mcp';
import {
  convertToModelMessages, isStepCount, type LanguageModel, streamText, toUIMessageStream, type UIMessage,
} from 'ai';
import { systemPrompt } from './prompt.js';

export interface ChatRun {
  model: LanguageModel;
  userId: string;
  token: string;
  mcpUrl: string;
  messages: UIMessage[];
  signal: AbortSignal;
}

/** The agent reaches Twiggy only through /mcp, with the user's own token. */
export async function runAgent({ model, userId, token, mcpUrl, messages, signal }: ChatRun) {
  const mcp = await createMCPClient({
    transport: { type: 'http', url: mcpUrl, headers: { Authorization: `Bearer ${token}` } },
  });
  const close = () => void mcp.close().catch(() => {});
  try {
    const tools = await mcp.tools();
    const result = streamText({
      model,
      instructions: await systemPrompt(userId),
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
    return toUIMessageStream({
      stream: result.stream,
      onError: () => 'The assistant hit a problem. Check your cart and orders, then try again.',
    });
  } catch (e) {
    close();
    throw e;
  }
}
