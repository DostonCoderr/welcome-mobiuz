// src/routes/admin.ts
import { Router, Request, Response } from 'express';
import { protect, requireRole } from '../middleware/auth';
import { getActiveBans, removeBan, clearAllBans } from '../utils/banStore';

const router = Router();

// Barcha endpointlar faqat admin uchun
router.use(protect, requireRole('admin'));

// ==================== BAN MANAGEMENT ====================

// Faol ban lar ro'yxati
router.get('/bans', (_req: Request, res: Response) => {
  res.json(getActiveBans());
});

// Barcha ban larni tozalash
// ⚠️ BU route ":key" dan OLDIN turishi shart!
router.delete('/bans', (_req: Request, res: Response) => {
  const count = clearAllBans();
  res.json({ message: `${count} ta ban olib tashlandi`, count });
});

// Bitta ban ni olib tashlash
router.delete('/bans/:key', (req: Request, res: Response) => {
  const raw = req.params.key;
  const keyStr = Array.isArray(raw) ? raw[0] : raw;
  if (!keyStr) return res.status(400).json({ error: 'Key kerak' });

  const key = decodeURIComponent(keyStr);
  const ok = removeBan(key);
  if (!ok) return res.status(404).json({ error: 'Ban topilmadi' });
  res.json({ message: 'Ban olib tashlandi', key });
});

export default router;