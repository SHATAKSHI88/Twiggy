import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { bearer, requireAuth } from '../http.js';
import { evalTokenInput, loginInput, profileUpdate, signupInput } from '../schemas.js';
import { createEvalUser, login, revokeToken, signup } from '../services/auth.js';
import { getProfile, updateProfile } from '../services/profile.js';

export function authRoutes() {
  const router = Router();
  const credentials = rateLimit({ windowMs: 15 * 60_000, limit: 30 });
  const evalTokens = rateLimit({ windowMs: 60_000, limit: 120 });

  router.post('/auth/signup', credentials, async (req, res) => {
    const { email, password, profile } = signupInput.parse(req.body);
    res.status(201).json(await signup(email, password, profile));
  });
  router.post('/auth/login', credentials, async (req, res) => {
    const { email, password } = loginInput.parse(req.body);
    res.json(await login(email, password));
  });
  router.post('/auth/logout', requireAuth, async (req, res) => {
    await revokeToken(bearer(req)!);
    res.status(204).end();
  });
  router.post('/eval/token', evalTokens, async (req, res) => {
    res.json(await createEvalUser(evalTokenInput.parse(req.body)));
  });
  router.get('/profile', requireAuth, async (_req, res) => {
    res.json(await getProfile(res.locals.userId));
  });
  router.put('/profile', requireAuth, async (req, res) => {
    res.json(await updateProfile(res.locals.userId, profileUpdate.parse(req.body)));
  });
  return router;
}
