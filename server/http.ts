import type { ErrorRequestHandler, Request, RequestHandler } from 'express';
import { z } from 'zod';
import { userIdForToken } from './services/auth.js';
import { DomainError } from './services/errors.js';

export const bearer = (req: Request) => /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];

export const requireAuth: RequestHandler = async (req, res, next) => {
  const token = bearer(req);
  const userId = token ? await userIdForToken(token) : null;
  if (!userId) {
    res.set('WWW-Authenticate', 'Bearer');
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Missing or invalid bearer token' });
    return;
  }
  res.locals.userId = userId;
  next();
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: 'INVALID_INPUT', message: z.prettifyError(err) });
  } else if (err instanceof DomainError) {
    res.status(err.status).json({ error: err.code, message: err.message });
  } else if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    res.status(err.status).json({ error: 'INVALID_INPUT', message: 'Bad request body' });
  } else {
    console.error(err);
    res.status(500).json({ error: 'INTERNAL', message: 'Something went wrong' });
  }
};
