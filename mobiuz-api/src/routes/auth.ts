import { Router } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import crypto from 'crypto';
import { User } from '../models/User';
import { protect, requireRole } from '../middleware/auth';
import { botAuth } from '../middleware/botAuth';
import { safeEqual, sha, newCode } from '../utils/security';

const router = Router();

// Javoblarga chiqmasligi kerak bo'lgan maydonlar
const SAFE =
  '-password -telegram_code -telegram_code_expires ' +
  '-login_code_hash -login_code_expires -login_attempts ' +
  '-reset_code_hash -reset_code_expires -reset_attempts ' +
  '-invite_code -invite_code_expires';

const COOKIE = { httpOnly: true, secure: true, sameSite: 'strict' as const };

// ==================== ADMIN TAKLIFI (Telegram deep link) ====================
// Havola: https://t.me/<bot>?start=adm_<token>
// Token 32 belgili, tasodifiy, bir martalik, 24 soat amal qiladi. Bazada faqat sha256 xeshi saqlanadi.
const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
const TOKEN_RE = /^[A-Za-z0-9_-]{24,60}$/;
const BOT_USERNAME = String(process.env.BOT_USERNAME || '').replace(/^@/, '').trim();

if (!BOT_USERNAME) console.warn('⚠️ BOT_USERNAME .env da yo\'q: admin taklif havolasi yaratilmaydi');

const issueInvite = (user: any) => {
  const token = crypto.randomBytes(24).toString('base64url'); // 32 belgi
  user.invite_code = sha(token);
  user.invite_code_expires = new Date(Date.now() + INVITE_TTL_MS);
  return {
    invite_link: BOT_USERNAME ? `https://t.me/${BOT_USERNAME}?start=adm_${token}` : null,
    invite_expires: user.invite_code_expires,
  };
};

// Ro'yxatda Telegram ID o'zi emas, faqat holati ko'rsatiladi
const publicUser = (u: any) => {
  const {
    password, telegram_id, telegram_code, telegram_code_expires,
    login_code_hash, login_code_expires, login_attempts,
    reset_code_hash, reset_code_expires, reset_attempts,
    invite_code, invite_code_expires, ...rest
  } = u;
  return {
    ...rest,
    telegram_linked: Boolean(telegram_id),
    invite_pending: Boolean(invite_code && invite_code_expires && new Date(invite_code_expires) > new Date()),
  };
};
const BAD_CODE = { error: 'Kod xato yoki muddati o\'tgan' };

const sendTg = async (chatId: string, text: string): Promise<boolean> => {
  try {
    const r = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    return ((await r.json()) as any).ok === true;
  } catch {
    return false;
  }
};

// ==================== LOGIN ====================

// 1-QADAM: email + parol -> Telegramga kod
router.post('/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').toLowerCase().trim();
    const password = String(req.body?.password || '');

    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Email yoki parol xato' });
    }
    if (!user.telegram_id) {
      return res.status(400).json({ error: 'Adminning Telegram ID si topilmadi' });
    }

    const code = newCode();
    user.login_code_hash = sha(code);
    user.login_code_expires = new Date(Date.now() + 5 * 60_000);
    user.login_attempts = 0;
    await user.save();

    const ok = await sendTg(
      user.telegram_id,
      `Mobiuz Admin tizimiga kirish uchun tasdiqlash kodi: ${code}`
    );
    if (!ok) return res.status(400).json({ error: 'Telegramga kod yuborishda xato' });

    res.json({ message: 'Kod Telegramingizga yuborildi', userId: user._id });
  } catch {
    res.status(500).json({ error: 'Server xatosi' });
  }
});

// 2-QADAM: kodni tekshirish, httpOnly cookie berish
router.post('/verify-code', async (req, res) => {
  try {
    const { userId, code } = req.body || {};
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json(BAD_CODE);

    const user = await User.findById(userId);
    if (
      !user ||
      !user.login_code_hash ||
      !user.login_code_expires ||
      user.login_code_expires < new Date()
    ) {
      return res.status(400).json(BAD_CODE);
    }

    if ((user.login_attempts || 0) >= 5) {
      user.login_code_hash = null;
      user.login_code_expires = null;
      await user.save();
      return res.status(429).json({ error: 'Juda ko\'p urinish. Qaytadan kiring' });
    }

    if (!safeEqual(sha(String(code || '')), user.login_code_hash)) {
      user.login_attempts = (user.login_attempts || 0) + 1;
      await user.save();
      return res.status(400).json(BAD_CODE);
    }

    user.login_code_hash = null;
    user.login_code_expires = null;
    user.login_attempts = 0;
    await user.save();

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET!, {
      algorithm: 'HS256',
      expiresIn: '12h',
    });
    res.cookie('admin_token', token, { ...COOKIE, maxAge: 12 * 60 * 60 * 1000 });

    res.json({ _id: user._id, name: user.name, email: user.email, role: user.role });
  } catch {
    res.status(500).json({ error: 'Server xatosi' });
  }
});

router.post('/logout', (_req, res) => {
  res.clearCookie('admin_token', COOKIE);
  res.json({ message: 'Chiqildi' });
});

// ==================== PAROLNI TIKLASH ====================

// Mavjud yoki mavjud emasligidan qat'i nazar javob bir xil, userId qaytarilmaydi
router.post('/forgot-password', async (req, res) => {
  const generic = { message: 'Agar bunday akkaunt mavjud bo\'lsa, kod Telegramga yuborildi' };
  try {
    const email = String(req.body?.email || '').toLowerCase().trim();
    const user = await User.findOne({ email });

    if (user && user.telegram_id) {
      const code = newCode();
      user.reset_code_hash = sha(code);
      user.reset_code_expires = new Date(Date.now() + 10 * 60_000);
      user.reset_attempts = 0;
      await user.save();
      await sendTg(user.telegram_id, `Parolni tiklash uchun kod: ${code}\n\nBu kod 10 daqiqa amal qiladi.`);
    }
    res.json(generic);
  } catch {
    res.json(generic);
  }
});


// ==================== VERIFY RESET CODE (yangi) ====================
// Kodni tekshiradi, lekin parolni o'zgartirmaydi.
// Muvaffaqiyatli bo'lsa — keyingi bosqichga o'tish uchun "ticket" beradi.

router.post('/verify-reset-code', async (req, res) => {
  try {
    const email = String(req.body?.email || '').toLowerCase().trim();
    const code = String(req.body?.code || '');

    if (!email || !code) {
      return res.status(400).json({ error: 'Email va kod kiritilishi shart' });
    }

    const user = await User.findOne({ email });

    if (
      !user ||
      !user.reset_code_hash ||
      !user.reset_code_expires ||
      user.reset_code_expires < new Date()
    ) {
      return res.status(400).json({ error: 'Kod xato yoki muddati o\'tgan' });
    }


    const inputHash = sha(code);
    if ((user.reset_attempts || 0) >= 5) {
      user.reset_code_hash = null;
      user.reset_code_expires = null;
      await user.save();
      return res.status(429).json({ error: 'Juda ko\'p urinish. Yangi kod so\'rang' });
    }

    if (!safeEqual(sha(code), user.reset_code_hash)) {
      user.reset_attempts = (user.reset_attempts || 0) + 1;
      await user.save();
      return res.status(400).json({ error: 'Kod xato yoki muddati o\'tgan' });
    }

    // ✅ Kod to'g'ri — endi "ticket" beramiz
    // Bu maxsus token — faqat parolni o'zgartirish uchun, 5 daqiqa amal qiladi
    const ticket = jwt.sign(
      { purpose: 'reset-password', uid: user._id, email },
      process.env.JWT_SECRET!,
      { algorithm: 'HS256', expiresIn: '5m' }
    );

    // Kodni qayta ishlatib bo'lmaydi — darhol o'chiramiz
    // (foydalanuvchi endi ticket bilan parolni o'zgartiradi)
    user.reset_code_hash = null;
    user.reset_code_expires = null;
    user.reset_attempts = 0;
    await user.save();

    res.json({ message: 'Kod tasdiqlandi', ticket });
  } catch {
    res.status(500).json({ error: 'Server xatosi' });
  }
});


// ==================== RESET-PASSWORD (yangilangan) ====================
// Endi code emas, TICKET qabul qiladi (verify-reset-code dan olingan)

router.post('/reset-password', async (req, res) => {
  try {
    const { ticket, newPassword } = req.body || {};

    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'Parol kamida 8 belgi bo\'lsin' });
    }

    if (!ticket || typeof ticket !== 'string') {
      return res.status(400).json({ error: 'Tasdiqlash ticket yo\'q. Qaytadan boshlang' });
    }

    // Ticket ni tekshirish
    let payload: any;
    try {
      payload = jwt.verify(ticket, process.env.JWT_SECRET!, { algorithms: ['HS256'] });
    } catch {
      return res.status(400).json({ error: 'Ticket yaroqsiz yoki muddati o\'tgan' });
    }

    if (payload.purpose !== 'reset-password') {
      return res.status(400).json({ error: 'Ticket noto\'g\'ri' });
    }

    const user = await User.findById(payload.uid);
    if (!user) {
      return res.status(400).json({ error: 'Foydalanuvchi topilmadi' });
    }

    user.password = newPassword;
    await user.save();

    res.json({ message: 'Parol muvaffaqiyatli o\'zgartirildi' });
  } catch {
    res.status(500).json({ error: 'Server xatosi' });
  }
});

// ==================== PROFIL ====================

router.get('/me', protect, async (req: any, res) => {
  try {
    const user = await User.findById(req.user.id).select(SAFE);
    if (!user) return res.status(404).json({ error: 'Topilmadi' });
    res.json(user);
  } catch {
    res.status(500).json({ error: 'Xatolik' });
  }
});

router.put('/profile', protect, async (req: any, res) => {
  try {
    const { name, phone, avatar } = req.body;
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { name, phone, avatar },
      { returnDocument: 'after', runValidators: true }
    ).select(SAFE);
    res.json(user);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/password', protect, async (req: any, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'Parol kamida 8 belgi bo\'lsin' });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'Topilmadi' });

    if (!(await user.comparePassword(String(oldPassword || '')))) {
      return res.status(400).json({ error: 'Eski parol xato' });
    }

    user.password = newPassword;
    await user.save();
    res.json({ message: 'Parol o\'zgartirildi' });
  } catch {
    res.status(500).json({ error: 'Server xatosi' });
  }
});

// ==================== ADMINLAR ====================

router.get('/users', protect, requireRole('admin', 'hr'), async (_req, res) => {
  try {
    const users = await User.find().sort({ rating: -1 }).lean();
    res.json(users.map(publicUser));
  } catch {
    res.status(500).json({ error: 'Xatolik' });
  }
});

router.post('/create-admin', protect, requireRole('admin'), async (req, res) => {
  try {
    const { name, email, password, role, phone } = req.body || {};

    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Parol kamida 8 belgi bo\'lsin' });
    }

    const cleanName = String(name || '').trim().slice(0, 100);
    if (!cleanName) return res.status(400).json({ error: 'Ism kiritilishi shart' });

    const mail = String(email || '').toLowerCase().trim();
    if (!/^\S+@\S+\.\S+$/.test(mail)) return res.status(400).json({ error: 'Email noto\'g\'ri' });
    if (await User.findOne({ email: mail })) {
      return res.status(400).json({ error: 'Bu email allaqachon mavjud' });
    }

    const user: any = new User({
      name: cleanName,
      email: mail,
      password,
      role: role === 'admin' ? 'admin' : 'hr',
      phone: String(phone || '').slice(0, 30),
    });
    const invite = issueInvite(user);
    await user.save();

    // Havola faqat shu javobda ko'rsatiladi (bazada token emas, xeshi)
    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      ...invite,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Admin: mavjud admin uchun yangi taklif havolasi (Telegram ulanmagan yoki almashtirish kerak bo'lsa)
router.post('/users/:id/invite', protect, requireRole('admin'), async (req: any, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Noto\'g\'ri ID' });
    }
    const user: any = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'Topilmadi' });

    const invite = issueInvite(user);
    await user.save();

    console.log(`[auth] admin ${req.user.id} issued invite link for user ${user._id}`);
    res.json({ _id: user._id, name: user.name, email: user.email, ...invite });
  } catch {
    res.status(500).json({ error: 'Server xatosi' });
  }
});

// Bot uchun: /start adm_<token> -> adminning Telegram ID sini bog'lash
router.post('/bind-telegram', botAuth, async (req, res) => {
  const token = String(req.body?.token || '');
  const telegramId = String(req.body?.telegram_id || '');

  if (!TOKEN_RE.test(token) || !/^\d{3,20}$/.test(telegramId)) {
    return res.status(400).json({ error: 'Havola yaroqsiz' });
  }

  try {
    const user: any = await User.findOne({
      invite_code: sha(token),
      invite_code_expires: { $gt: new Date() },
    });
    if (!user) {
      return res.status(404).json({ error: 'Havola yaroqsiz yoki muddati o\'tgan' });
    }

    // Bitta Telegram akkaunt faqat bitta adminga bog'lanadi
    const taken = await User.findOne({ telegram_id: telegramId, _id: { $ne: user._id } }).select('_id');
    if (taken) {
      return res.status(409).json({ error: 'Bu Telegram akkaunt boshqa adminga bog\'langan' });
    }

    user.telegram_id = telegramId;
    user.invite_code = null; // bir martalik
    user.invite_code_expires = null;
    await user.save();

    console.log(`[auth] telegram linked for admin ${user._id}`);
    res.json({ message: 'Telegram bog\'landi', name: user.name, email: user.email, role: user.role });
  } catch {
    res.status(500).json({ error: 'Server xatosi' });
  }
});

router.delete('/users/:id', protect, requireRole('admin'), async (req: any, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'O\'zingizni o\'chira olmaysiz' });
    }
    await User.findByIdAndDelete(req.params.id);
    res.status(204).send();
  } catch {
    res.status(500).json({ error: 'Xatolik' });
  }
});

export default router;