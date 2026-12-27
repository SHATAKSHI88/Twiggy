import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth } from '../http.js';
import { DIETS } from '../models/enums.js';
import { allergenList } from '../schemas.js';
import { createGroupLink, groupAdd, groupMenu } from '../services/group.js';

const friend = z.object({ diet: z.enum(DIETS), allergens: allergenList.default([]) });
const item = friend.extend({ dishId: z.string().max(64), quantity: z.number().int().min(1).max(5) });

export function groupRoutes() {
  const router = Router();
  const guests = rateLimit({ windowMs: 60_000, limit: 60 });

  router.post('/group', requireAuth, async (_req, res) => {
    res.status(201).json(await createGroupLink(res.locals.userId));
  });
  // No login for friends: the unguessable code is the permission.
  router.post('/group/:code/menu', guests, async (req, res) => {
    res.json(await groupMenu(String(req.params.code), friend.parse(req.body)));
  });
  router.post('/group/:code/items', guests, async (req, res) => {
    const { dishId, quantity, ...who } = item.parse(req.body);
    res.json(await groupAdd(String(req.params.code), who, dishId, quantity));
  });
  return router;
}
