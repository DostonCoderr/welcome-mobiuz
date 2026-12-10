import 'dotenv/config';
import express, { Request, Response, NextFunction, RequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import authRoutes from './routes/auth';
import departmentRoutes from './routes/departments';
import positionRoutes from './routes/positions';
import employeeRoutes from './routes/employees';
import sectionRoutes from './routes/sections';
import bannerRoutes from './routes/banners';
import feedbackRoutes from './routes/feedbacks';
import notificationRoutes from './routes/notifications';
import adaptationSurveyRoutes from './routes/adaptationSurveys';
import adaptationReports from './routes/adaptationReports';
import { startAdaptationScheduler } from './services/adaptationScheduler';
import { banStore, cleanupBans } from './utils/banStore';
import webappRoutes from './routes/webapp';
import { protect, requireRole } from './middleware/auth';
import adminRoutes from './routes/admin';
import { botAuth } from './middleware/botAuth';

for (const k of ['MONGODB_URI', 'JWT_SECRET', 'SESSION_SECRET', 'BOT_SECRET', 'BOT_TOKEN']) {
  if (!process.env[k]) { console.error(`❌ .env da ${k} yo'q`); process.exit(1); }
}

const app = express();
app.set('trust proxy', 1); // nginx ortida
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Lokal ishlaganda .env ga localhost originlarini qo'shing
const allowedOrigins = (process.env.CORS_ORIGINS || 'https://welcome-mobi.uz,https://admin.welcome-mobi.uz')
  .split(',').map((s) => s.trim()).filter(Boolean);

app.use(cors({
  origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin)),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-bot-secret', 'x-telegram-init-data'],
}));

// CSRF: o'zgartiruvchi so'rovlar faqat ruxsat etilgan originlardan
app.use((req: Request, res: Response, next: NextFunction) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.headers['x-bot-secret']) return next();
  const o = req.headers.origin;
  if (o && !allowedOrigins.includes(o)) return res.status(403).json({ error: 'Origin ruxsat etilmagan' });
  next();
});

app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));

// NoSQL injection himoyasi
app.use((req, _res, next) => {
  const sanitize = (obj: any): any => {
    if (Array.isArray(obj)) return obj.map(sanitize);
    if (obj !== null && typeof obj === 'object') {
      return Object.keys(obj).reduce((acc, key) => {
        if (key.startsWith('$') || key.includes('.')) return acc;
        acc[key] = sanitize(obj[key]);
        return acc;
      }, {} as any);
    }
    return obj;
  };
  if (req.body) req.body = sanitize(req.body);
  if (req.params) req.params = sanitize(req.params);
  next();
});

// ==================== RATE LIMIT ====================
const base = { standardHeaders: true, legacyHeaders: false };
const isBot = (req: Request) => req.headers['x-bot-secret'] === process.env.BOT_SECRET;
const hasWebSession = (req: Request) =>
  req.path.startsWith('/webapp/') && !!req.headers.authorization;
const hasTgInit = (req: Request) =>
  req.path.startsWith('/adaptation-surveys') && typeof req.headers['x-telegram-init-data'] === 'string';
const hasIdentity = (req: Request) => hasWebSession(req) || hasTgInit(req);

// ---------- Kalit generatorlari ----------
// banGuard uchun: ANIQ IP (IPv6 da ham to'liq manzil)
const ipExact = (req: Request): string => req.ip || 'unknown';

// rateLimit uchun: IPv6 subnet (express-rate-limit talab qiladi)
const ipOf = (req: Request): string => ipKeyGenerator(req.ip || '');

// IP + email (banGuard uchun — aniq IP)
const ipEmailKey = (req: Request): string => {
  const email = String(req.body?.email || '').toLowerCase().trim().slice(0, 100);
  return `${ipExact(req)}|${email || 'noemail'}`;
};

// IP + userId (banGuard uchun — aniq IP)
const ipUserIdKey = (req: Request): string => {
  const uid = typeof req.body?.userId === 'string' ? req.body.userId : 'x';
  return `${ipExact(req)}|${uid.slice(0, 40)}`;
};

// ---------- BAN GUARD: N marta oshsa → T vaqtga ban ----------

function banGuard(opts: {
  keyFn: (req: Request) => string;
  threshold: number;
  windowMs: number;
  banMs: number;
  countOnlyErrors?: boolean;
  name?: string;
}) {
  const tag = opts.name || 'ban';

  return (req: Request, res: Response, next: NextFunction) => {
    const key = opts.keyFn(req);
    const now = Date.now();
    const entry = banStore.get(key);

    // 1) BAN TEKSHIRUVI — javobdan OLDIN
    if (entry && entry.bannedUntil > now) {
      const left = Math.ceil((entry.bannedUntil - now) / 1000);
      const mins = Math.ceil(left / 60);
      console.log(`[banGuard:${tag}] BANNED key=${key} left=${left}s`);
      res.setHeader('Retry-After', String(left));
      return res.status(429).json({
        error: `Juda ko'p urinish. ${mins} daqiqadan keyin qayta urinib ko'ring`,
        retryAfter: left,
        banned: true,
      });
    }

    // 2) Oyna eskirganmi? Tozalash
    if (entry && now - entry.firstAt > opts.windowMs) {
      banStore.delete(key);
    }

    // 3) countOnlyErrors = false → JAVOBDAN OLDIN sanaymiz
    //    (forgot-password kabi: muvaffaqiyatli so'rov ham sanaladi)
    if (!opts.countOnlyErrors) {
      const cur = banStore.get(key) || { count: 0, firstAt: now, bannedUntil: 0 };
      if (cur.count === 0) cur.firstAt = now;
      cur.count += 1;
      console.log(`[banGuard:${tag}] count=${cur.count}/${opts.threshold} (pre)`);

      if (cur.count >= opts.threshold) {
        cur.bannedUntil = now + opts.banMs;
        cur.count = 0;
        cur.firstAt = now;
        console.log(`[banGuard:${tag}] 🚫 BAN APPLIED key=${key} for ${opts.banMs / 1000}s`);
      }
      banStore.set(key, cur);

      // Xotira tozalash
     if (banStore.size > 10_000) cleanupBans(opts.windowMs);
    }

    // 4) countOnlyErrors = true → JAVOBDAN KEYIN sanaymiz (faqat 4xx/5xx, 429 emas)
    if (opts.countOnlyErrors) {
      let done = false;
      const onDone = () => {
        if (done) return;
        done = true;

        if (res.statusCode < 400 || res.statusCode === 429) return;

        const cur = banStore.get(key) || { count: 0, firstAt: now, bannedUntil: 0 };
        if (cur.count === 0) cur.firstAt = now;
        cur.count += 1;
        console.log(`[banGuard:${tag}] count=${cur.count}/${opts.threshold} (post-error)`);

        if (cur.count >= opts.threshold) {
          cur.bannedUntil = now + opts.banMs;
          cur.count = 0;
          cur.firstAt = now;
          console.log(`[banGuard:${tag}] 🚫 BAN APPLIED key=${key} for ${opts.banMs / 1000}s`);
        }
        banStore.set(key, cur);

       if (banStore.size > 10_000) cleanupBans(opts.windowMs);
      };
      res.on('finish', onDone);
      res.on('close', onDone);
    }

    next();
  };
}

// ---------- 1) Umumiy himoya (kimlik belgisisiz) ----------
app.use('/api', rateLimit({
  ...base, windowMs: 60_000, limit: 300,
  skip: (req) => isBot(req) || hasIdentity(req),
}));

// ---------- 2) Umumiy himoya (kimlik belgisi bor) ----------
app.use('/api', rateLimit({
  ...base, windowMs: 60_000, limit: 6000,
  skip: (req) => isBot(req) || !hasIdentity(req),
}));

// ==================== LOGIN ====================
// IP: 15 daqiqada 10 marta xato → 15 daqiqa ban
// IP+email: 15 daqiqada 5 marta xato → 15 daqiqa ban
app.use('/api/auth/login', banGuard({
  keyFn: ipExact, threshold: 10, windowMs: 15 * 60_000, banMs: 15 * 60_000,
  countOnlyErrors: true, name: 'login-ip',
}));
app.use('/api/auth/login', banGuard({
  keyFn: ipEmailKey, threshold: 5, windowMs: 15 * 60_000, banMs: 15 * 60_000,
  countOnlyErrors: true, name: 'login-ip-email',
}));
app.use('/api/auth/login', rateLimit({
  ...base, windowMs: 15 * 60_000, limit: 30,
  keyGenerator: ipOf,
  message: { error: "Juda ko'p urinish. 15 daqiqadan keyin qayta urinib ko'ring" },
}));

// ==================== VERIFY-CODE (2FA) ====================
// IP: 15 daqiqada 15 marta xato → 15 daqiqa ban
// IP+userId: 15 daqiqada 5 marta xato → 1 soat ban (kod brute-force)
app.use('/api/auth/verify-code', banGuard({
  keyFn: ipExact, threshold: 15, windowMs: 15 * 60_000, banMs: 15 * 60_000,
  countOnlyErrors: true, name: 'verify-ip',
}));
app.use('/api/auth/verify-code', banGuard({
  keyFn: ipUserIdKey, threshold: 5, windowMs: 15 * 60_000, banMs: 60 * 60_000,
  countOnlyErrors: true, name: 'verify-ip-user',
}));
app.use('/api/auth/verify-code', rateLimit({
  ...base, windowMs: 15 * 60_000, limit: 40,
  keyGenerator: ipOf,
  message: { error: "Juda ko'p urinish. 15 daqiqadan keyin qayta urinib ko'ring" },
}));

// ==================== FORGOT-PASSWORD ====================
// IP+email: 3 marta → 1 soat ban (javobdan OLDIN sanaladi)
// IP: 15 daqiqada 10 marta → 1 soat ban (turli emaillarga spam)
app.use('/api/auth/forgot-password', banGuard({
  keyFn: ipEmailKey, threshold: 3, windowMs: 15 * 60_000, banMs: 60 * 60_000,
  countOnlyErrors: false, name: 'forgot-ip-email',
}));
app.use('/api/auth/forgot-password', banGuard({
  keyFn: ipExact, threshold: 10, windowMs: 15 * 60_000, banMs: 60 * 60_000,
  countOnlyErrors: false, name: 'forgot-ip',
}));
app.use('/api/auth/forgot-password', rateLimit({
  ...base, windowMs: 15 * 60_000, limit: 30,
  keyGenerator: ipOf,
  message: { error: "Juda ko'p so'rov. 15 daqiqadan keyin qayta urinib ko'ring" },
}));

// ==================== RESET-PASSWORD ====================
// IP: 15 daqiqada 10 marta xato → 15 daqiqa ban
// IP+email: 15 daqiqada 5 marta xato → 1 soat ban (kod brute-force)
app.use('/api/auth/reset-password', banGuard({
  keyFn: ipExact, threshold: 10, windowMs: 15 * 60_000, banMs: 15 * 60_000,
  countOnlyErrors: true, name: 'reset-ip',
}));
app.use('/api/auth/reset-password', banGuard({
  keyFn: ipEmailKey, threshold: 5, windowMs: 15 * 60_000, banMs: 60 * 60_000,
  countOnlyErrors: true, name: 'reset-ip-email',
}));
app.use('/api/auth/reset-password', rateLimit({
  ...base, windowMs: 15 * 60_000, limit: 30,
  keyGenerator: ipOf,
  message: { error: "Juda ko'p urinish. 15 daqiqadan keyin qayta urinib ko'ring" },
}));

// ==================== Mini app ====================
app.use('/api/webapp', rateLimit({
  ...base, windowMs: 60_000, limit: 240,
  skip: (req) => req.path === '/session',
  keyGenerator: (req) => String(req.headers.authorization || 'anon').slice(-32),
}));
app.use('/api/adaptation-surveys', rateLimit({
  ...base, windowMs: 60_000, limit: 120,
  skip: (req) => typeof req.headers['x-telegram-init-data'] !== 'string',
  keyGenerator: (req) => String(req.headers['x-telegram-init-data']).slice(-32),
}));
app.use('/api/webapp/session', rateLimit({ ...base, windowMs: 15 * 60_000, limit: 60 }));

// ==================== Bot endpointlari ====================
app.use('/api/auth/bind-telegram', botAuth, rateLimit({
  ...base, windowMs: 15 * 60_000, limit: 5,
  keyGenerator: (req) => String(req.body?.telegram_id || 'x'),
}));
app.use('/api/employees/verify', botAuth, rateLimit({
  ...base, windowMs: 60 * 60_000, limit: 5,
  keyGenerator: (req) => String(req.body?.passport || 'x').toUpperCase(),
}));

// ==================== UPLOAD ====================
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// Faqat rasm beriladi: html/svg/js/php va boshqa har qanday fayl 404.
// nosniff + sandbox CSP: rasm deb nomlangan polyglot fayl ham brauzerda skript sifatida bajarilmaydi.
const IMG_PATH = /^\/[^/]+\.(jpe?g|png|webp|gif)$/i;
app.use('/uploads', (req: Request, res: Response, next: NextFunction) => {
  if (!['GET', 'HEAD'].includes(req.method) || !IMG_PATH.test(req.path)) {
    return res.status(404).end();
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
  res.setHeader('Content-Disposition', 'inline');
  next();
}, express.static(uploadsDir, { dotfiles: 'deny', index: false, redirect: false }));

const IMG_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
const upload = multer({
  storage: multer.diskStorage({
    destination: (_r, _f, cb) => cb(null, uploadsDir),
    filename: (_r, file, cb) =>
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_r, file, cb) =>
    cb(null, IMG_EXT.includes(path.extname(file.originalname).toLowerCase()) &&
      /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)),
});

const adminOnly = [protect, requireRole('admin', 'hr')] as RequestHandler[];

app.post('/api/upload', adminOnly, upload.single('image'), (req: Request, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'Faqat rasm (jpg, png, webp, gif, 5MB gacha)' });
  res.json({ url: `/uploads/${req.file.filename}` });
});




// ==================== ROUTES ====================
app.use('/api/auth', authRoutes);
app.use('/api/webapp', webappRoutes);                 // mini app: initData sessiyasi
app.use('/api/employees', employeeRoutes);            // marshrut ichida himoyalangan
app.use('/api/departments', adminOnly, departmentRoutes);
app.use('/api/positions', adminOnly, positionRoutes);
app.use('/api/sections', adminOnly, sectionRoutes);
app.use('/api/banners', adminOnly, bannerRoutes);
app.use('/api/feedbacks', adminOnly, feedbackRoutes);
app.use('/api/notifications', adminOnly, notificationRoutes);
// Himoya marshrutning o'zida: admin = JWT + rol, xodim = Telegram imzosi
app.use('/api/adaptation-surveys/admin', adaptationReports);
app.use('/api/adaptation-surveys', adaptationSurveyRoutes);
app.use('/api/admin', adminRoutes);

// Xato ushlagich (stack trace tashqariga chiqmaydi)
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: 'Fayl juda katta yoki noto\'g\'ri' });
  }
  console.error(err);
  res.status(500).json({ error: 'Server xatosi' });
});

mongoose.connect(process.env.MONGODB_URI!)
  .then(() => {
    console.log('✅ MongoDB bazasiga ulandi');
    startAdaptationScheduler();   // avtomatik taklif va eslatmalar (soatiga 1 marta)
  })
  .catch((e) => console.error('❌ MongoDB xatosi:', e.message));

// Faqat lokal tarmoqda tinglaydi: tashqaridan faqat nginx (443) orqali kiriladi.
// Boshqa manzil kerak bo'lsa .env: HOST=0.0.0.0
const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '127.0.0.1';
app.listen(PORT, HOST, () => console.log(`🚀 API ishga tushdi: http://${HOST}:${PORT}`));