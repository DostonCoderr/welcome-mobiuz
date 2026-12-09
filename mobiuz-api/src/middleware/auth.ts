import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';

interface AuthRequest extends Request {
  user?: any;
}

// Admin panel: avval Authorization header, bo'lmasa httpOnly cookie
export const protect = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const h = req.headers.authorization;
  const token = h && h.startsWith('Bearer ') ? h.slice(7) : req.cookies?.admin_token;

  if (!token) return res.status(401).json({ error: 'Token topilmadi' });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET!, { algorithms: ['HS256'] });
    next();
  } catch {
    res.status(401).json({ error: 'Token yaroqsiz yoki muddati o\'tgan' });
  }
};

// Rolni bazadan tekshiradi (token ichidagi ma'lumotga ishonmaydi)
export const requireRole = (...roles: string[]) =>
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const u = await User.findById(req.user?.id).select('role');
      if (!u || !roles.includes(u.role)) {
        return res.status(403).json({ error: 'Ruxsat yo\'q' });
      }
      next();
    } catch {
      res.status(403).json({ error: 'Ruxsat yo\'q' });
    }
  };