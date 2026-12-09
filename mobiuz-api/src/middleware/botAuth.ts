import { Request, Response, NextFunction } from 'express';
import { safeEqual } from '../utils/security';

export const botAuth = (req: Request, res: Response, next: NextFunction) => {
  const s = req.headers['x-bot-secret'];
  if (typeof s !== 'string' || !process.env.BOT_SECRET || !safeEqual(s, process.env.BOT_SECRET)) {
    return res.status(403).json({ error: 'Ruxsat berilmagan' });
  }
  next();
};