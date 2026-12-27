import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PORT, ROOT } from './config.js';
import { connectDb } from './db.js';

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

const clientDist = resolve(ROOT, 'client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // SPA fallback for everything except the API and MCP paths.
  app.get(/^\/(?!api(\/|$)|mcp(\/|$)).*/, (_req, res) => {
    res.sendFile(resolve(clientDist, 'index.html'));
  });
}

await connectDb();
app.listen(PORT, () => console.log(`Listening on :${PORT}`));
