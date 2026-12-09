import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';

import { AdaptationSurvey } from '../models/AdaptationSurvey';
import { AdaptationResponse } from '../models/AdaptationResponse';
import { AdaptationSurveyVersion } from '../models/AdaptationSurveyVersion';
import { AdaptationInvite } from '../models/AdaptationInvite';
import { Employee } from '../models/Employee';
import { Position } from '../models/Position';

import { protect, requireRole } from '../middleware/auth';
import { telegramWebAppAuth } from '../middleware/telegramWebAppAuth';

const router = Router();

// Admin marshrutlari: JWT + rol. Xodim marshrutlari: Telegram imzosi (telegramWebAppAuth)
const admin = [protect, requireRole('admin', 'hr')];

const getAdminId = (req: Request): string | null => {
  const user = (req as any).user;
  return user?.id || user?._id || user?.userId || null;
};

const getEmployee = (req: Request): any => (req as any).employee;

const validId = (id: string): boolean => mongoose.Types.ObjectId.isValid(id);

const getRouteId = (req: Request): string => {
  const value = req.params.id;
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
};

// Ichki xato matni mijozga chiqmaydi
const fail = (res: Response, error: unknown) => {
  console.error('[AdaptationSurveys]', error instanceof Error ? error.message : error);
  return res.status(500).json({ success: false, message: 'Server error' });
};

// ---------- Sana: muddat Toshkent kuni oxirigacha amal qiladi ----------
const TZ_OFFSET_MS = 5 * 60 * 60 * 1000; // Toshkent UTC+5

const startOfTodayLocal = (now = new Date()): Date => {
  const local = new Date(now.getTime() + TZ_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - TZ_OFFSET_MS);
};

const dateFilter = (now = new Date()) => ({
  $and: [
    {
      $or: [
        { start_date: { $exists: false } },
        { start_date: null },
        { start_date: { $lte: now } },
      ],
    },
    {
      // deadline sanasi UTC yarim tunga yoziladi: kun oxirigacha ochiq tursin
      $or: [
        { deadline: { $exists: false } },
        { deadline: null },
        { deadline: { $gte: startOfTodayLocal(now) } },
      ],
    },
  ],
});

// Xodimga ichki maydonlar yuborilmaydi
const forEmployee = (survey: any) => {
  const { created_by, updated_by, ...rest } = survey;
  return rest;
};

const MAX_TEXT = 3000;
const DAY_MS = 86400000;

// ---------- TZ: yangi maydonlar ----------
const str = (v: any, max = 2000): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v: any, d: number): number => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : d);
const clamp = (n: number, a: number, b: number): number => Math.min(b, Math.max(a, n));

// Ko'rsatma, maqsad, shkala, taklif va takrorlash sozlamalari (tozalangan holda)
const extraFields = (b: any) => {
  const inv = b?.invitation || {};
  return {
    instruction_uz: str(b?.instruction_uz),
    instruction_ru: str(b?.instruction_ru),
    purpose_uz: str(b?.purpose_uz),
    purpose_ru: str(b?.purpose_ru),
    scale_labels: Array.isArray(b?.scale_labels)
      ? b.scale_labels.slice(0, 10).map((l: any) => ({
          value: clamp(int(l?.value, 1), 1, 7),
          uz: str(l?.uz, 200),
          ru: str(l?.ru, 200),
        }))
      : [],
    invitation: {
      enabled: inv.enabled === true,
      days_after_hire: clamp(int(inv.days_after_hire, 30), 0, 730),
      reminder_after_days: (Array.isArray(inv.reminder_after_days) ? inv.reminder_after_days : [])
        .map(Number)
        .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= 60)
        .slice(0, 5),
      max_reminders: clamp(int(inv.max_reminders, 2), 0, 5),
    },
    repeat_allowed: b?.repeat_allowed === true,
    repeat_after_days: clamp(int(b?.repeat_after_days, 30), 1, 730),
  };
};

// Xodim ma'lumoti javobga muhrlanadi (keyin bo'lim o'zgarsa ham tarix saqlanadi)
const snapshot = async (empId: any) => {
  const e: any = await Employee.findById(empId)
    .populate('department', 'name_uz name_ru')
    .populate('position', 'name_uz name_ru')
    .lean();
  if (!e) return undefined;
  return {
    full_name: e.full_name,
    department: e.department?.name_ru || e.department?.name_uz || '',
    position: e.position?.name_ru || e.position?.name_uz || '',
    hire_date: e.hire_date || e.createdAt,
    language: e.language,
  };
};

// Takroriy topshirish vaqti keldimi (yangi navbat, eskisi ustiga yozilmaydi)
const repeatDue = (survey: any, last: any): boolean => {
  if (!last || last.status !== 'submitted' || !survey.repeat_allowed) return false;
  const days = (Date.now() - new Date(last.submitted_at || last.updatedAt).getTime()) / DAY_MS;
  return days >= (survey.repeat_after_days ?? 30);
};

// Xodimning shu so'rovnomadagi holati: joriy javob, navbat raqami, bloklanganmi
const resolveAttempt = async (survey: any, employeeId: any) => {
  const last: any = await AdaptationResponse.findOne({ survey: survey._id, employee: employeeId })
    .sort({ wave: -1 });

  if (!last) return { existing: null as any, wave: 1, blocked: false };
  if (last.status !== 'submitted') return { existing: last, wave: last.wave || 1, blocked: false };
  if (repeatDue(survey, last)) return { existing: null as any, wave: (last.wave || 1) + 1, blocked: false };
  return { existing: last, wave: last.wave || 1, blocked: true };
};

const validateSurvey = (body: any): string | null => {
  if (!body || typeof body !== 'object') return 'Invalid body';

  if (typeof body.title_uz !== 'string' || !body.title_uz.trim()) return 'Uzbek title is required';
  if (typeof body.title_ru !== 'string' || !body.title_ru.trim()) return 'Russian title is required';
  if (body.title_uz.length > 300 || body.title_ru.length > 300) return 'Title is too long';

  const audiences = ['new_employees', 'all_employees', 'managers'];
  if (!audiences.includes(body.audience)) return 'Invalid audience';

  const statuses = ['draft', 'active', 'completed', 'archived'];
  if (!statuses.includes(body.status || 'draft')) return 'Invalid status';

  if (!Array.isArray(body.questions) || body.questions.length === 0) {
    return 'At least one question is required';
  }
  if (body.questions.length > 100) return 'Too many questions (max 100)';

  if (
    body.target_days !== undefined &&
    (!Array.isArray(body.target_days) ||
      body.target_days.some((day: any) => !Number.isInteger(day) || day < 1 || day > 365))
  ) {
    return 'target_days must contain integers between 1 and 365';
  }

  if (body.start_date && Number.isNaN(new Date(body.start_date).getTime())) {
    return 'Invalid start date';
  }
  if (body.deadline && Number.isNaN(new Date(body.deadline).getTime())) {
    return 'Invalid deadline';
  }
  if (
    body.start_date &&
    body.deadline &&
    new Date(body.deadline) < new Date(body.start_date)
  ) {
    return 'Deadline cannot be earlier than start date';
  }

  const ids = new Set<string>();
  const types = ['text', 'rating', 'single', 'multiple'];

  for (const q of body.questions) {
    if (!q || typeof q !== 'object') return 'Invalid question';

    if (typeof q.question_id !== 'string' || !q.question_id || ids.has(q.question_id)) {
      return 'Every question must have a unique question_id';
    }
    ids.add(q.question_id);

    if (!types.includes(q.type)) return `Invalid question type: ${q.type}`;

    if (
      typeof q.title_uz !== 'string' || !q.title_uz.trim() ||
      typeof q.title_ru !== 'string' || !q.title_ru.trim()
    ) {
      return `Question ${q.question_id} needs both language titles`;
    }

    if (q.type === 'rating') {
      const min = q.min_rating ?? 1;
      const max = q.max_rating ?? 7;
      if (min < 1 || max > 7 || min > max) return `Invalid rating range: ${q.question_id}`;
    }

    if (['single', 'multiple'].includes(q.type)) {
      if (!Array.isArray(q.options) || !q.options.length) {
        return `Options are required: ${q.question_id}`;
      }
      if (q.options.length > 30) return `Too many options: ${q.question_id}`;

      const values = new Set<string>();
      for (const option of q.options) {
        if (
          !option ||
          typeof option.value !== 'string' || !option.value ||
          typeof option.label_uz !== 'string' || !option.label_uz.trim() ||
          typeof option.label_ru !== 'string' || !option.label_ru.trim()
        ) {
          return `Invalid option in ${q.question_id}`;
        }
        if (values.has(option.value)) return `Duplicate option value in ${q.question_id}`;
        values.add(option.value);
      }
    }
  }

  if (body.invitation !== undefined && (typeof body.invitation !== 'object' || body.invitation === null)) {
    return 'Invalid invitation settings';
  }
  if (body.scale_labels !== undefined && !Array.isArray(body.scale_labels)) {
    return 'Invalid scale_labels';
  }

  return null;
};

const isEligible = async (survey: any, employee: any): Promise<boolean> => {
  if (!employee || employee.is_verified !== true) return false;

  if (survey.audience === 'all_employees') return true;

  if (survey.audience === 'managers') {
    const position = await Position.findById(employee.position).select('is_manager is_active');
    return Boolean(position && position.is_active !== false && position.is_manager === true);
  }

  if (survey.audience === 'new_employees') {
    // Ishga qabul sanasi: hire_date, bo'lmasa createdAt
    const hired = employee.hire_date || employee.createdAt;
    if (!hired) return false;

    const days = Array.isArray(survey.target_days) ? survey.target_days : [7, 30, 60, 90];
    const maxDays = days.length ? Math.max(...days) : 90;
    const elapsed = (Date.now() - new Date(hired).getTime()) / DAY_MS;

    return elapsed >= 0 && elapsed <= maxDays;
  }

  return false;
};

const countEligible = async (survey: any): Promise<number> => {
  if (survey.audience === 'all_employees') {
    return Employee.countDocuments({ is_verified: true });
  }

  if (survey.audience === 'managers') {
    const positions = await Position.find({ is_manager: true, is_active: true }).distinct('_id');
    return Employee.countDocuments({ is_verified: true, position: { $in: positions } });
  }

  if (survey.audience === 'new_employees') {
    const days = Array.isArray(survey.target_days) ? survey.target_days : [7, 30, 60, 90];
    const maxDays = days.length ? Math.max(...days) : 90;
    const cutoff = new Date(Date.now() - maxDays * 86400000);

    const now = new Date();
    return Employee.countDocuments({
      is_verified: true,
      $or: [
        { hire_date: { $gte: cutoff, $lte: now } },
        { hire_date: null, createdAt: { $gte: cutoff, $lte: now } },
      ],
    });
  }

  return 0;
};

const validateAnswers = (questions: any[], answers: any[], submit: boolean): string | null => {
  if (!Array.isArray(answers)) return 'Answers must be an array';

  const questionMap = new Map<string, any>(questions.map((q: any) => [q.question_id, q]));
  const answered = new Set<string>();

  for (const answer of answers) {
    if (!answer || typeof answer !== 'object') return 'Invalid answer';

    const q = questionMap.get(answer.question_id);

    if (!q) return `Unknown question: ${answer.question_id}`;
    if (answered.has(answer.question_id)) return `Duplicate answer: ${answer.question_id}`;
    answered.add(answer.question_id);

    if (q.type === 'text' && answer.text !== undefined) {
      if (typeof answer.text !== 'string') return `Invalid text answer: ${q.question_id}`;
      if (answer.text.length > MAX_TEXT) return `Text is too long: ${q.question_id}`;
    }

    if (q.type === 'rating' && answer.rating !== undefined) {
      const min = q.min_rating ?? 1;
      const max = q.max_rating ?? 7;
      if (!Number.isInteger(answer.rating) || answer.rating < min || answer.rating > max) {
        return `Invalid rating: ${q.question_id}`;
      }
    }

    if (q.type === 'single' || q.type === 'multiple') {
      const selected = answer.selected_options ?? [];
      if (!Array.isArray(selected)) return `Invalid selected options: ${q.question_id}`;
      if (q.type === 'single' && selected.length > 1) return `Only one option allowed: ${q.question_id}`;

      const allowed = (q.options || []).map((o: any) => o.value);
      if (selected.some((value: any) => !allowed.includes(value))) {
        return `Unknown option: ${q.question_id}`;
      }
    }
  }

  if (submit) {
    for (const q of questions) {
      if (!q.required) continue;

      const answer = answers.find((a: any) => a.question_id === q.question_id);
      if (!answer) return `Required question unanswered: ${q.question_id}`;

      if (q.type === 'text' && !answer.text?.trim()) return `Required text unanswered: ${q.question_id}`;
      if (q.type === 'rating' && typeof answer.rating !== 'number') {
        return `Required rating unanswered: ${q.question_id}`;
      }
      if (
        ['single', 'multiple'].includes(q.type) &&
        (!answer.selected_options || !answer.selected_options.length)
      ) {
        return `Required selection unanswered: ${q.question_id}`;
      }
    }
  }

  return null;
};

// Faqat savol turiga mos maydonlar saqlanadi (begona maydonlar tashlab yuboriladi)
const cleanAnswers = (questions: any[], answers: any[]): any[] => {
  const questionMap = new Map<string, any>(questions.map((q: any) => [q.question_id, q]));

  return answers.map((a: any) => {
    const q = questionMap.get(a.question_id);
    const out: any = { question_id: a.question_id };

    if (q?.type === 'text') out.text = String(a.text ?? '').slice(0, MAX_TEXT);
    if (q?.type === 'rating' && typeof a.rating === 'number') out.rating = a.rating;
    if (q?.type === 'single' || q?.type === 'multiple') {
      out.selected_options = [...new Set<string>(a.selected_options ?? [])];
    }
    return out;
  });
};

const completionPercentage = (questions: any[], answers: any[]): number => {
  if (!questions.length) return 0;

  const count = questions.filter((q) => {
    const a = answers.find((item) => item.question_id === q.question_id);
    if (!a) return false;
    if (q.type === 'text') return Boolean(a.text?.trim());
    if (q.type === 'rating') return typeof a.rating === 'number';
    return Array.isArray(a.selected_options) && a.selected_options.length > 0;
  }).length;

  return Math.round((count / questions.length) * 100);
};

// =====================================================
// ADMIN: LIST
// =====================================================

router.get('/', ...admin, async (_req: Request, res: Response) => {
  try {
    const surveys = await AdaptationSurvey.find()
      .populate('created_by', 'name email')
      .populate('updated_by', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    const data = await Promise.all(
      surveys.map(async (survey) => {
        const [draft, submitted, eligible] = await Promise.all([
          AdaptationResponse.countDocuments({ survey: survey._id, status: 'draft' }),
          AdaptationResponse.countDocuments({ survey: survey._id, status: 'submitted' }),
          countEligible(survey),
        ]);

        return {
          ...survey,
          statistics: { draft, submitted, total: draft + submitted },
          eligible_employee_count: eligible,
        };
      })
    );

    return res.json({ success: true, data });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// WEBAPP: AVAILABLE SURVEYS
// Bu route /:id dan oldin turishi shart.
// =====================================================

router.get('/available', telegramWebAppAuth, async (req: Request, res: Response) => {
  try {
    const employee = getEmployee(req);

    if (!employee) {
      return res.status(401).json({
        success: false,
        message: 'Employee authentication required',
      });
    }

    const surveys = await AdaptationSurvey.find({
      status: 'active',
      ...dateFilter(),
    })
      .sort({ createdAt: -1 })
      .lean();

    const eligible = [];
    for (const survey of surveys) {
      if (await isEligible(survey, employee)) eligible.push(survey);
    }

    const responses = await AdaptationResponse.find({
      employee: employee._id,
      survey: { $in: eligible.map((s) => s._id) },
    })
      .sort({ wave: 1 })
      .lean();

    // wave o'sish tartibida: Map da har so'rovnoma uchun eng oxirgi urinish qoladi
    const responseMap = new Map(responses.map((r) => [String(r.survey), r]));

    const data = eligible.map((survey) => {
      const last: any = responseMap.get(String(survey._id));
      const again = repeatDue(survey, last);

      return {
        ...forEmployee(survey),
        response_status: again ? null : last?.status || null,
        completion_percentage: again ? 0 : last?.completion_percentage || 0,
        already_submitted: last?.status === 'submitted' && !again,
        can_edit: again || !last || (last.status === 'draft' && survey.allow_edit),
      };
    });

    return res.json({ success: true, data });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// ADMIN: CREATE
// =====================================================

router.post('/', ...admin, async (req: Request, res: Response) => {
  try {
    const validation = validateSurvey(req.body);
    if (validation) {
      return res.status(400).json({ success: false, message: validation });
    }

    const adminId = getAdminId(req);
    if (!adminId || !validId(adminId)) {
      return res.status(401).json({ success: false, message: 'Admin authentication required' });
    }

    const body = req.body;

    const survey = await AdaptationSurvey.create({
      title_uz: body.title_uz,
      title_ru: body.title_ru,
      description_uz: body.description_uz || '',
      description_ru: body.description_ru || '',
      status: body.status || 'draft',
      audience: body.audience,
      questions: body.questions,
      target_days: body.target_days || [7, 30, 60, 90],
      start_date: body.start_date || null,
      deadline: body.deadline || null,
      allow_edit: body.allow_edit ?? true,
      allow_anonymous: false,
      ...extraFields(body),
      created_by: adminId,
      version: 1,
    });

    return res.status(201).json({ success: true, message: 'Survey created', data: survey });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// ADMIN: GET ONE
// =====================================================

router.get('/:id', ...admin, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    if (!validId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey ID' });
    }

    const survey = await AdaptationSurvey.findById(id)
      .populate('created_by', 'name email')
      .populate('updated_by', 'name email');

    if (!survey) {
      return res.status(404).json({ success: false, message: 'Survey not found' });
    }

    return res.json({ success: true, data: survey });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// ADMIN: UPDATE + VERSION HISTORY SNAPSHOT
// Status bu yerda O'ZGARMAYDI: status faqat PATCH /:id/status orqali.
// =====================================================

router.put('/:id', ...admin, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    if (!validId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey ID' });
    }

    const validation = validateSurvey(req.body);
    if (validation) {
      return res.status(400).json({ success: false, message: validation });
    }

    const adminId = getAdminId(req);
    if (!adminId || !validId(adminId)) {
      return res.status(401).json({ success: false, message: 'Admin authentication required' });
    }

    const survey = await AdaptationSurvey.findById(id);
    if (!survey) {
      return res.status(404).json({ success: false, message: 'Survey not found' });
    }

    const body = req.body;
    const oldSnapshot = survey.toObject();

    // Faqat MAZMUN o'zgarsa versiya oshadi; taklif/takrorlash sozlamalari qoralamalarni bekor qilmaydi
    const extra = extraFields(body);
    const { invitation: _ni, repeat_allowed: _nr, repeat_after_days: _nd, ...contentExtra } = extra;
    const { invitation: _oi, repeat_allowed: _or, repeat_after_days: _od, ...oldContentExtra } =
      extraFields(oldSnapshot);

    const newContent = {
      title_uz: body.title_uz,
      title_ru: body.title_ru,
      description_uz: body.description_uz || '',
      description_ru: body.description_ru || '',
      audience: body.audience,
      questions: body.questions,
      target_days: body.target_days || [7, 30, 60, 90],
      start_date: body.start_date || null,
      deadline: body.deadline || null,
      allow_edit: body.allow_edit ?? true,
      ...contentExtra,
    };

    const oldContent = {
      title_uz: survey.title_uz,
      title_ru: survey.title_ru,
      description_uz: survey.description_uz || '',
      description_ru: survey.description_ru || '',
      audience: survey.audience,
      questions: survey.questions.map((q: any) => q.toObject?.() || q),
      target_days: survey.target_days,
      start_date: survey.start_date || null,
      deadline: survey.deadline || null,
      allow_edit: survey.allow_edit,
      ...oldContentExtra,
    };

    const changed = JSON.stringify(oldContent) !== JSON.stringify(newContent);

    if (changed) {
      await AdaptationSurveyVersion.create({
        survey: survey._id,
        version: survey.version,
        snapshot: oldSnapshot,
        changed_by: new mongoose.Types.ObjectId(adminId),
      });
      survey.version += 1;
    }

    survey.title_uz = body.title_uz;
    survey.title_ru = body.title_ru;
    survey.description_uz = body.description_uz || '';
    survey.description_ru = body.description_ru || '';
    survey.audience = body.audience;
    survey.questions = body.questions;
    survey.target_days = body.target_days || [7, 30, 60, 90];
    survey.start_date = body.start_date || undefined;
    survey.deadline = body.deadline || undefined;
    survey.allow_edit = body.allow_edit ?? true;
    survey.allow_anonymous = false;
    survey.set(extra);
    survey.updated_by = new mongoose.Types.ObjectId(adminId);

    await survey.save();

    return res.json({
      success: true,
      message: changed ? 'Survey updated; previous version saved' : 'Survey updated',
      data: survey,
    });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// ADMIN: CHANGE STATUS
// =====================================================

router.patch('/:id/status', ...admin, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    const statuses = ['draft', 'active', 'completed', 'archived'];

    if (!validId(id) || !statuses.includes(req.body?.status)) {
      return res.status(400).json({ success: false, message: 'Invalid ID or status' });
    }

    const survey = await AdaptationSurvey.findByIdAndUpdate(
      id,
      { status: req.body.status, updated_by: getAdminId(req) },
      { new: true, runValidators: true }
    );

    if (!survey) {
      return res.status(404).json({ success: false, message: 'Survey not found' });
    }

    return res.json({ success: true, data: survey });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// ADMIN: DUPLICATE
// =====================================================

router.post('/:id/duplicate', ...admin, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    if (!validId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey ID' });
    }

    const original = await AdaptationSurvey.findById(id);
    if (!original) {
      return res.status(404).json({ success: false, message: 'Survey not found' });
    }

    const adminId = getAdminId(req);
    if (!adminId || !validId(adminId)) {
      return res.status(401).json({ success: false, message: 'Admin authentication required' });
    }

    const duplicate = await AdaptationSurvey.create({
      title_uz: `${original.title_uz} (Nusxa)`,
      title_ru: `${original.title_ru} (Копия)`,
      description_uz: original.description_uz,
      description_ru: original.description_ru,
      status: 'draft',
      audience: original.audience,
      questions: original.questions,
      target_days: original.target_days,
      allow_edit: original.allow_edit,
      allow_anonymous: false,
      ...extraFields(original.toObject()),
      created_by: adminId,
      version: 1,
    });

    return res.status(201).json({ success: true, data: duplicate });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// ADMIN: DELETE
// =====================================================

router.delete('/:id', ...admin, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    if (!validId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey ID' });
    }

    const survey = await AdaptationSurvey.findById(id);
    if (!survey) {
      return res.status(404).json({ success: false, message: 'Survey not found' });
    }

    const submitted = await AdaptationResponse.countDocuments({
      survey: survey._id,
      status: 'submitted',
    });

    // Javoblari bor so'rovnoma faqat ARXIVDAN o'chiriladi (tasodifan o'chirishdan himoya)
    if (submitted > 0 && survey.status !== 'archived') {
      return res.status(409).json({
        success: false,
        message: 'Archive the survey before deleting it with its responses',
      });
    }

    await Promise.all([
      AdaptationResponse.deleteMany({ survey: survey._id }),
      AdaptationSurveyVersion.deleteMany({ survey: survey._id }),
      AdaptationInvite.deleteMany({ survey: survey._id }),
    ]);

    console.log(
      `[AdaptationSurveys] deleted survey ${survey._id} with ${submitted} submitted responses by admin ${getAdminId(req)}`,
    );

    await survey.deleteOne();

    return res.json({ success: true, message: 'Survey deleted' });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// ADMIN: RESPONSES
// =====================================================

router.get('/:id/responses', ...admin, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    if (!validId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey ID' });
    }

    const survey = await AdaptationSurvey.findById(id);
    if (!survey) {
      return res.status(404).json({ success: false, message: 'Survey not found' });
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const [data, total] = await Promise.all([
      AdaptationResponse.find({ survey: survey._id })
        .populate({
          path: 'employee',
          select: 'full_name passport department position', // telegram_id kerak emas
          populate: [
            { path: 'department', select: 'name_uz name_ru' },
            { path: 'position', select: 'name_uz name_ru is_manager' },
          ],
        })
        .sort({ submitted_at: -1, updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AdaptationResponse.countDocuments({ survey: survey._id }),
    ]);

    return res.json({
      success: true,
      data,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// ADMIN: STATISTICS
// =====================================================

router.get('/:id/statistics', ...admin, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    if (!validId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey ID' });
    }

    const survey = await AdaptationSurvey.findById(id);
    if (!survey) {
      return res.status(404).json({ success: false, message: 'Survey not found' });
    }

    const [draft, submitted, eligible, ratings] = await Promise.all([
      AdaptationResponse.countDocuments({ survey: survey._id, status: 'draft' }),
      AdaptationResponse.countDocuments({ survey: survey._id, status: 'submitted' }),
      countEligible(survey),
      AdaptationResponse.aggregate([
        { $match: { survey: survey._id, status: 'submitted' } },
        { $unwind: '$answers' },
        { $match: { 'answers.rating': { $type: 'number' } } },
        {
          $group: {
            _id: '$answers.question_id',
            average: { $avg: '$answers.rating' },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    return res.json({
      success: true,
      data: {
        total_responses: draft + submitted,
        draft_responses: draft,
        submitted_responses: submitted,
        eligible_employee_count: eligible,
        response_rate: eligible ? Math.round((submitted / eligible) * 100) : 0,
        rating_statistics: ratings,
      },
    });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// ADMIN: VERSION HISTORY
// =====================================================

router.get('/:id/versions', ...admin, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    if (!validId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey ID' });
    }

    const survey = await AdaptationSurvey.findById(id);
    if (!survey) {
      return res.status(404).json({ success: false, message: 'Survey not found' });
    }

    const versions = await AdaptationSurveyVersion.find({ survey: survey._id })
      .populate('changed_by', 'name email')
      .sort({ version: -1 })
      .lean();

    return res.json({ success: true, current_version: survey.version, data: versions });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// WEBAPP: GET SURVEY FOR ANSWERING
// =====================================================

router.get('/:id/respond', telegramWebAppAuth, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    const employee = getEmployee(req);

    if (!validId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey ID' });
    }

    const survey = await AdaptationSurvey.findOne({
      _id: id,
      status: 'active',
      ...dateFilter(),
    }).lean();

    if (!survey) {
      return res.status(404).json({ success: false, message: 'Active survey not found' });
    }

    if (!(await isEligible(survey, employee))) {
      return res.status(403).json({ success: false, message: 'You are not eligible' });
    }

    const attempt = await resolveAttempt(survey, employee._id);
    let response: any = attempt.existing ? attempt.existing.toObject() : null;

    if (attempt.blocked) {
      return res.status(409).json({
        success: false,
        message: 'Survey already submitted',
        data: response,
      });
    }

    // Savollar o'zgargan: eski qoralama yangi savollarga mos emas, o'chirib yangidan boshlaymiz
    if (response && response.survey_version !== survey.version) {
      await AdaptationResponse.deleteOne({ _id: response._id, status: 'draft' });
      response = null;
    }

    return res.json({
      success: true,
      data: { survey: forEmployee(survey), response: response || null },
    });
  } catch (error) {
    return fail(res, error);
  }
});

// =====================================================
// WEBAPP: SAVE DRAFT / SUBMIT
// =====================================================

router.post('/:id/responses', telegramWebAppAuth, async (req: Request, res: Response) => {
  try {
    const id = getRouteId(req);
    const employee = getEmployee(req);
    const { answers, submit = false } = req.body || {};

    if (!validId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey ID' });
    }

    if (typeof submit !== 'boolean') {
      return res.status(400).json({ success: false, message: 'submit must be boolean' });
    }

    const survey = await AdaptationSurvey.findOne({
      _id: id,
      status: 'active',
      ...dateFilter(),
    });

    if (!survey) {
      return res.status(404).json({ success: false, message: 'Active survey not found' });
    }

    if (!(await isEligible(survey, employee))) {
      return res.status(403).json({ success: false, message: 'You are not eligible' });
    }

    const attempt = await resolveAttempt(survey, employee._id);
    let existing: any = attempt.existing;

    if (attempt.blocked) {
      return res.status(409).json({ success: false, message: 'Survey already submitted' });
    }

    // Savollar o'zgargan: eski qoralamani tashlab, yangi versiya bo'yicha boshlaymiz
    if (existing && existing.survey_version !== survey.version) {
      await existing.deleteOne();
      existing = null;
    }

    if (existing && !survey.allow_edit && !submit) {
      return res.status(403).json({ success: false, message: 'Editing is disabled' });
    }

    const validation = validateAnswers(survey.questions, answers, submit);
    if (validation) {
      return res.status(400).json({ success: false, message: validation });
    }

    const cleaned = cleanAnswers(survey.questions, answers);
    const now = new Date();
    const completion = completionPercentage(survey.questions, cleaned);

    const ratingAnswers = cleaned.filter((a: any) => typeof a.rating === 'number');
    const totalScore = ratingAnswers.length
      ? ratingAnswers.reduce((sum: number, a: any) => sum + a.rating, 0)
      : undefined;

    const response =
      existing ||
      new AdaptationResponse({
        survey: survey._id,
        employee: employee._id,
        survey_version: survey.version,
        wave: attempt.wave,
        started_at: now,
      });

    response.answers = cleaned;
    response.last_saved_at = now;
    response.completion_percentage = submit ? 100 : completion;

    if (totalScore !== undefined) response.total_score = totalScore;

    // Birinchi saqlashda va yakuniy yuborishda xodim ma'lumoti muhrlanadi
    if (submit || !response.employee_snapshot?.full_name) {
      response.employee_snapshot = await snapshot(employee._id);
    }

    if (submit) {
      response.status = 'submitted';
      response.submitted_at = now;
    } else {
      response.status = 'draft';
    }

    await response.save();

    return res.json({
      success: true,
      message: submit ? 'Survey submitted successfully' : 'Response saved successfully',
      data: response,
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A response already exists for this survey',
      });
    }

    return fail(res, error);
  }
});

export default router;