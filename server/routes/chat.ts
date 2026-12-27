import { type LanguageModel, pipeUIMessageStreamToResponse, type UIMessage } from 'ai';
import { json, Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { bearer, requireAuth } from '../http.js';
import { runAgent } from '../services/agent.js';
import { modelFromEnv } from '../services/llm.js';

// System messages from the browser are not accepted.
const chatInput = z.object({
  id: z.string().min(1).max(100),
  messages: z
    .array(z.looseObject({
      id: z.string(),
      role: z.enum(['user', 'assistant']),
      parts: z.array(z.looseObject({ type: z.string() })),
    }))
    .min(1),
});
const HISTORY = 30;

export function chatRoutes(model?: LanguageModel) {
  const router = Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 20, keyGenerator: (_req, res) => res.locals.userId });

  router.post('/', json({ limit: '1mb' }), requireAuth, limit, async (req, res) => {
    const body = chatInput.parse(req.body);
    let messages = body.messages.slice(-HISTORY) as unknown as UIMessage[];
    messages = messages.slice(messages.findIndex((m) => m.role === 'user'));
    if (messages.at(-1)?.role !== 'user') {
      res.status(400).json({ error: 'INVALID_INPUT', message: 'The last message must be from the user' });
      return;
    }
    const abort = new AbortController();
    res.on('close', () => abort.abort());

    const stream = await runAgent({
      model: model ?? modelFromEnv(),
      userId: res.locals.userId,
      token: bearer(req)!,
      // Loopback: the same Express app serves /mcp.
      mcpUrl: `http://127.0.0.1:${req.socket.localPort}/mcp`,
      chatId: body.id,
      messages,
      signal: abort.signal,
    });
    pipeUIMessageStreamToResponse({ response: res, stream });
  });
  return router;
}
