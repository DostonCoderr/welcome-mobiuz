import { Request, Response, NextFunction } from 'express';
import { Employee } from '../models/Employee';
import { verifyInitData } from '../utils/security';

export const telegramWebAppAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const BOT_TOKEN = process.env.BOT_TOKEN?.trim();
    if (!BOT_TOKEN) {
      console.error('[TelegramAuth] BOT_TOKEN env topilmadi');
      return res.status(500).json({ success: false, message: 'Server sozlanmagan' });
    }

    const initData = req.headers['x-telegram-init-data'];
    if (typeof initData !== 'string' || !initData) {
      return res.status(401).json({ success: false, message: 'Telegram initData is required' });
    }

    const telegramUser = verifyInitData(initData, BOT_TOKEN);
    if (!telegramUser) {
      return res.status(401).json({ success: false, message: 'Telegram signature verification failed' });
    }

    const employee = await Employee.findOne({
      telegram_id: String(telegramUser.id),
      is_verified: true,
    });
    if (!employee) {
      return res.status(403).json({ success: false, message: 'Verified employee not found' });
    }

    (req as any).employee = employee;
    (req as any).telegramUser = telegramUser;
    return next();
  } catch (error) {
    console.error('Telegram WebApp auth error:', (error as Error).message);
    return res.status(500).json({ success: false, message: 'Telegram authentication failed' });
  }
};