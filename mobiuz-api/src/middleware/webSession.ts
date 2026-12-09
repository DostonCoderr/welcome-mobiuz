import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export const signSession = (p: { eid: string; pos: string | null; tg: string }) =>
  jwt.sign({ typ: 'webapp', ...p }, process.env.SESSION_SECRET!, {
    algorithm: 'HS256',
    expiresIn: '12h',
  });

export const webSession = (req: Request, res: Response, next: NextFunction) => {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return res.status(401).json({ error: 'Sessiya yo\'q' });
  try {
    const d: any = jwt.verify(h.slice(7), process.env.SESSION_SECRET!, { algorithms: ['HS256'] });
    if (d.typ !== 'webapp') throw new Error('typ');
    (req as any).web = { eid: d.eid, pos: d.pos || null, tg: d.tg };
    next();
  } catch {
    res.status(401).json({ error: 'Sessiya yaroqsiz' });
  }
};