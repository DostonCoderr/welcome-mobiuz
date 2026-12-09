import { Router } from 'express';
import { Employee } from '../models/Employee';
import { protect, requireRole } from '../middleware/auth';
import { botAuth } from '../middleware/botAuth';

const router = Router();
const admin = [protect, requireRole('admin', 'hr')];

// 1. Barcha xodimlar (Admin Panel)
router.get('/', ...admin, async (_req, res) => {
  try {
    const employees = await Employee.find()
      .populate('department position')
      .sort({ createdAt: -1 });
    res.json(employees);
  } catch {
    res.status(500).json({ error: 'Xatolik yuz berdi' });
  }
});

// 2. Telegram ID orqali xodim (FAQAT BOT)
router.get('/telegram/:telegramId', botAuth, async (req, res) => {
  try {
    const employee = await Employee.findOne({
      telegram_id: String(req.params.telegramId),
    }).populate('department position');
    if (!employee) return res.status(404).json({ error: 'Topilmadi' });
    res.json(employee);
  } catch {
    res.status(500).json({ error: 'Xatolik yuz berdi' });
  }
});

// 3. Passport va sana orqali tekshirish (FAQAT BOT)
// 3. Passport va sana orqali tekshirish (FAQAT BOT, POST)
router.post('/verify', botAuth, async (req, res) => {
  try {
    const passport = String(req.body?.passport || '').trim().toUpperCase();
    const birth_date = String(req.body?.birth_date || '').trim();
    if (!passport || !birth_date) return res.status(400).json({ error: 'Maydonlar to\'liq emas' });

    const employee: any = await Employee.findOne({ passport });
    const dbDate = employee ? String(employee.birth_date).split('T')[0] : null;

    // Ikkala holat uchun bir xil javob
    if (!employee || dbDate !== birth_date) {
      return res.status(404).json({ error: 'Topilmadi' });
    }

    res.json(employee);
  } catch (error) {
    console.error('❌ /verify xatosi:', (error as Error).message);
    res.status(500).json({ error: 'Serverda xatolik' });
  }
});

// 4. Bitta xodim (Admin Panel)
router.get('/:id', ...admin, async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id).populate('department position');
    if (!employee) return res.status(404).json({ error: 'Topilmadi' });
    res.json(employee);
  } catch {
    res.status(500).json({ error: 'Xatolik yuz berdi' });
  }
});

// 5. Yangi xodim (Admin Panel)
router.post('/', ...admin, async (req, res) => {
  try {
    const employee = new Employee(req.body);
    await employee.save();
    res.status(201).json(employee);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// 6. Xodimni tahrirlash (Admin Panel)
router.put('/:id', ...admin, async (req, res) => {
  try {
    const employee = await Employee.findByIdAndUpdate(
      req.params.id,
      req.body,
      { returnDocument: 'after' }
    );
    res.json(employee);
  } catch {
    res.status(500).json({ error: 'Xatolik yuz berdi' });
  }
});

// 7. Xodimni o'chirish (Admin Panel)
router.delete('/:id', ...admin, async (req, res) => {
  try {
    await Employee.findByIdAndDelete(req.params.id);
    res.status(204).send();
  } catch {
    res.status(500).json({ error: 'Xatolik yuz berdi' });
  }
});

// 8. Boshqa xodimlardan Telegram ID ni tozalash (FAQAT BOT)
router.patch('/clear-telegram/:tgId', botAuth, async (req, res) => {
  try {
    await Employee.updateMany(
      { telegram_id: String(req.params.tgId) },
      { $set: { telegram_id: null } }
    );
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Xatolik yuz berdi' });
  }
});

// 9. Telegram ID ni saqlash (FAQAT BOT)
router.patch('/:id/telegram', botAuth, async (req, res) => {
  try {
    const employee = await Employee.findByIdAndUpdate(
      req.params.id,
      { telegram_id: String(req.body?.telegram_id || ''), is_verified: true },
      { returnDocument: 'after' }
    );
    if (!employee) return res.status(404).json({ error: 'Xodim topilmadi' });
    res.json(employee);
  } catch (error) {
    console.error('❌ Telegram ID saqlashda xato:', (error as Error).message);
    res.status(500).json({ error: 'Xatolik yuz berdi' });
  }
});

// 10. Tilni saqlash (FAQAT BOT)
router.patch('/:id/language', botAuth, async (req, res) => {
  try {
    const language = req.body?.language === 'ru' ? 'ru' : 'uz';
    const employee = await Employee.findByIdAndUpdate(
      req.params.id,
      { language },
      { returnDocument: 'after' }
    );
    res.json(employee);
  } catch {
    res.status(500).json({ error: 'Xatolik yuz berdi' });
  }
});

export default router;