import { Router, RequestHandler } from 'express';
import { Employee } from '../models/Employee';
import { Section } from '../models/Section';
import { Banner } from '../models/Banner';
import { Notification } from '../models/Notification';
import { Feedback } from '../models/Feedback';
import { verifyInitData } from '../utils/security';
import { signSession, webSession } from '../middleware/webSession';

const router = Router();

// Async xatolarni umumiy xato ushlagichga uzatadi
const h = (fn: (req: any, res: any) => Promise<unknown>): RequestHandler =>
    (req, res, next) => { fn(req, res).catch(next); };

const strip = ({ visible_positions, ...rest }: any) => rest;
const allowed = (list: any[] | undefined, pos: string | null) =>
    !!pos && (list || []).some((x) => String(x) === pos);

// Telegram initData -> sessiya tokeni
router.post('/session', h(async (req, res) => {
    const initData = String(req.body?.initData || '');

    console.log('[MiniApp Auth]', {
        initDataPresent: Boolean(initData),
        initDataLength: initData.length,
        botTokenLoaded: Boolean(process.env.BOT_TOKEN),
    });

    const user = verifyInitData(
        initData,
        process.env.BOT_TOKEN || ''
    );

    if (!user) {
        console.log('[MiniApp Auth] Telegram validation failed');
        return res.status(401).json({ error: 'initData yaroqsiz' });
    }

    console.log('[MiniApp Auth] Telegram user ID:', user.id);

    const emp: any = await Employee.findOne({ telegram_id: String(user.id), is_verified: true })
        .populate('department position');

    if (!emp) {
        console.log('[MiniApp Auth] Employee not linked');
        return res.status(403).json({ error: 'Tasdiqlanmagan' });
    }

    res.json({
        token: signSession({
            eid: String(emp._id),
            pos: emp.position ? String(emp.position._id) : null,
            tg: String(user.id),
        }),
        employee: {
            _id: emp._id,
            full_name: emp.full_name,
            language: emp.language,
            department: emp.department,
            position: emp.position,
            hire_date: emp.hire_date || emp.createdAt,
        },
    });
}));

// Bo'limlar: ruxsatsiz private bo'limlar umuman yuborilmaydi
router.get('/sections', webSession, h(async (req, res) => {
    const all: any[] = await Section.find({ is_active: true }).populate('department').sort({ order: 1 }).lean();
    res.json({
        public: all.filter((s) => s.is_public).map(strip),
        private: all.filter((s) => !s.is_public && allowed(s.visible_positions, req.web.pos)).map(strip),
    });
}));

router.get('/sections/:id', webSession, h(async (req, res) => {
    try {
        const s: any = await Section.findById(req.params.id).populate('department').lean();
        if (!s || !s.is_active || !(s.is_public || allowed(s.visible_positions, req.web.pos))) {
            return res.status(404).json({ error: 'Topilmadi' });
        }
        res.json(strip(s));
    } catch {
        res.status(404).json({ error: 'Topilmadi' });
    }
}));

router.get('/banners', webSession, h(async (_req, res) => {
    res.json(await Banner.find({ is_active: true }).sort({ order: 1 }).lean());
}));

router.get('/notifications', webSession, h(async (req, res) => {
    const all: any[] = await Notification.find({ is_active: true }).sort({ order: 1 }).lean();
    res.json(all.filter((n) => n.is_public || allowed(n.visible_positions, req.web.pos)).map(strip));
}));

const CATEGORIES = ['general', 'content', 'ux', 'bug'] as const;
type Category = (typeof CATEGORIES)[number];

router.post('/feedback', webSession, h(async (req, res) => {
    const rating = Math.min(5, Math.max(1, Number(req.body?.rating) || 0));
    if (!rating) return res.status(400).json({ error: 'Reyting noto\'g\'ri' });

    const raw = String(req.body?.category || 'general');
    const category: Category = (CATEGORIES as readonly string[]).includes(raw) ? (raw as Category) : 'general';

    const doc = await Feedback.create({
        employee: req.web.eid, // klientdan emas, sessiyadan
        rating,
        comment: String(req.body?.comment || '').slice(0, 1000),
        category,
    });
    res.status(201).json(doc);
}));

export default router;