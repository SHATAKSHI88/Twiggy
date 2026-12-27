import type { LanguageModel } from 'ai';
import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT } from './config.js';
import { errorHandler } from './http.js';
import { mcpRoutes } from './mcp.js';
import { authRoutes } from './routes/auth.js';
import { chatRoutes } from './routes/chat.js';
import { groupRoutes } from './routes/group.js';
import { commerceRoutes } from './routes/commerce.js';
import { orderEventRoutes } from './routes/order-events.js';

export function createApp({ model }: { model?: LanguageModel } = {}) {
  const app = express();
  app.set('trust proxy', 1); // Render's proxy
  app.use('/api/chat', chatRoutes(model)); // has its own, larger body limit
  app.use(express.json({ limit: '50kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/mcp', mcpRoutes());
  app.use('/api', authRoutes());
  app.use('/api', groupRoutes());
  app.use('/api', orderEventRoutes()); // before /orders/:id
  app.use('/api', commerceRoutes());
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'No such endpoint' });
  });

  const clientDist = resolve(ROOT, 'client/dist');
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    // SPA fallback for everything except the API and MCP paths.
    app.get(/^\/(?!api(\/|$)|mcp(\/|$)).*/, (_req, res) => {
      res.sendFile(resolve(clientDist, 'index.html'));
    });
  }
  app.use(errorHandler);
  return app;
}
