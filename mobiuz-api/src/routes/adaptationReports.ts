import { Router, Request, Response, NextFunction } from 'express';
import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { AdaptationSurvey } from '../models/AdaptationSurvey';
import { AdaptationResponse } from '../models/AdaptationResponse';
import { protect, requireRole } from '../middleware/auth';
import { BLOCKS, SURVEY_TEMPLATE, QUESTIONS } from '../data/orgSocialization';

const router = Router();

const h = (fn: (req: any, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

// Natijalar FAQAT vakolatli xodimlarga (TZ: доступ)
router.use(protect, requireRole('admin', 'hr'));

const DAY = 86400000;
const RISK = 4;
const validId = (v: unknown) => mongoose.isValidObjectId(v);
const num = (v: any): number | null => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? n : null;
};
const avg = (a: number[]): number | null =>
  a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 100) / 100 : null;
const median = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round(((s[m - 1] + s[m]) / 2) * 10) / 10;
};

const blockOf = (q: any): string =>
  q.block || BLOCKS.find((b) => q.order >= b.from && q.order <= b.to)?.key || 'other';

/** Blok o'rtachasi faqat JAVOB BERILGAN savollar bo'yicha: o'tkazilgan javob hech qachon 0 emas. */
function scoreResponse(r: any, survey: any) {
  const byId = new Map<string, number>();
  for (const a of r.answers || []) {
    if (typeof a.rating === 'number') byId.set(a.question_id, a.rating);
  }

  const blocks: Record<string, number[]> = {};
  for (const q of survey.questions) {
    const v = byId.get(q.question_id);
    if (v === undefined) continue;
    (blocks[blockOf(q)] ||= []).push(v);
  }

  const out: Record<string, any> = { answered: byId.size, total: survey.questions.length, byId };
  for (const b of BLOCKS) out[b.key] = avg(blocks[b.key] || []);
  out.overall = avg([...byId.values()]);
  return out;
}

const isRisk = (sc: any) => BLOCKS.some((b) => typeof sc[b.key] === 'number' && sc[b.key] < RISK);

/**
 * Xodim ma'lumoti: avval javobga muhrlangan snapshot, bo'sh maydonlar esa
 * xodimning hozirgi kartasidan olinadi (eski javoblarda snapshot bo'lmasligi mumkin).
 */
function mergeSnapshot(r: any) {
  const e = r.employee && typeof r.employee === 'object' ? r.employee : null;
  const live = e
    ? {
        full_name: e.full_name || '',
        department: e.department?.name_ru || e.department?.name_uz || '',
        position: e.position?.name_ru || e.position?.name_uz || '',
        hire_date: e.hire_date || e.createdAt || null,
        language: e.language || '',
      }
    : {};
  const stored = r.employee_snapshot || {};
  const snap: Record<string, any> = { ...live };
  for (const [k, v] of Object.entries(stored)) if (v !== undefined && v !== null && v !== '') snap[k] = v;
  return { snap, live: e ? live : null };
}

async function loadRows(surveyId: string, qs: any) {
  const survey: any = await AdaptationSurvey.findById(surveyId).lean();
  if (!survey) return null;

  const f: Record<string, any> = { survey: survey._id };

  const status = String(qs.status || 'all');
  if (status === 'submitted') f.status = 'submitted';
  else if (status === 'incomplete') f.status = { $ne: 'submitted' };

  const wave = num(qs.wave);
  if (wave) f.wave = wave === 1 ? { $in: [1, null] } : wave;

  // Sana: Toshkent vaqti bo'yicha kun boshi / oxiri
  const from = qs.from ? new Date(`${String(qs.from).slice(0, 10)}T00:00:00+05:00`) : null;
  const to = qs.to ? new Date(`${String(qs.to).slice(0, 10)}T23:59:59.999+05:00`) : null;
  const okFrom = from && !Number.isNaN(from.getTime());
  const okTo = to && !Number.isNaN(to.getTime());
  if (okFrom || okTo) {
    const range = { ...(okFrom && { $gte: from }), ...(okTo && { $lte: to }) };
    f.$or = [
      { submitted_at: range },
      { status: { $ne: 'submitted' }, last_saved_at: range },
    ];
  }

  const docs: any[] = await AdaptationResponse.find(f)
    .populate({
      path: 'employee',
      select: 'full_name department position hire_date createdAt language',
      populate: [
        { path: 'department', select: 'name_uz name_ru' },
        { path: 'position', select: 'name_uz name_ru' },
      ],
    })
    .sort({ submitted_at: -1, last_saved_at: -1 })
    .limit(10000)
    .lean();

  // Snapshot'siz eski javoblarga bir martalik muhr qo'yiladi (keyingi so'rovlarda tarix saqlanadi)
  const fill = docs
    .filter((r) => !r.employee_snapshot?.full_name && r.employee && typeof r.employee === 'object')
    .map((r) => ({
      updateOne: {
        filter: { _id: r._id },
        update: { $set: { employee_snapshot: mergeSnapshot(r).live } },
      },
    }));
  if (fill.length) {
    AdaptationResponse.bulkWrite(fill as any).catch((e) =>
      console.error('[AdaptationReports] snapshot backfill', e?.message || e));
  }

  const dep = typeof qs.department === 'string' ? qs.department.slice(0, 100) : '';
  const tMin = num(qs.tenure_min);
  const tMax = num(qs.tenure_max);

  const rows = docs
    .map((r) => {
      const { snap } = mergeSnapshot(r);
      const end = r.submitted_at ? new Date(r.submitted_at).getTime() : Date.now();
      const tenure = snap.hire_date ? Math.max(0, Math.floor((end - new Date(snap.hire_date).getTime()) / DAY)) : null;
      const employeeId = r.employee && typeof r.employee === 'object' ? r.employee._id : r.employee;
      return { r, snap, tenure, employeeId, sc: scoreResponse(r, survey) };
    })
    .filter((x) =>
      (!dep || x.snap.department === dep) &&
      (tMin === null || (x.tenure !== null && x.tenure >= tMin)) &&
      (tMax === null || (x.tenure !== null && x.tenure <= tMax)));

  return { survey, rows };
}

type Row = NonNullable<Awaited<ReturnType<typeof loadRows>>>['rows'][number];

const blockAverages = (xs: Row[]) =>
  Object.fromEntries(
    BLOCKS.map((b) => [b.key, avg(xs.map((x) => x.sc[b.key]).filter((v: any) => v !== null))]),
  );

// TZ dagi 35 savollik shablon -> QORALAMA so'rovnoma
router.post('/template/org-socialization', h(async (req, res) => {
  const survey = await AdaptationSurvey.create({
    ...SURVEY_TEMPLATE,
    questions: QUESTIONS,
    status: 'draft',
    audience: 'new_employees',
    target_days: [90], // yaroqlilik oynasi: ishga kirgandan 90 kungacha
    allow_anonymous: false,
    created_by: req.user.id,
    version: 1,
  } as any);

  res.status(201).json({ success: true, data: survey });
}));

// Hisobot (filtrlar: department, from, to, tenure_min, tenure_max, status, wave)
router.get('/:id/report', h(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Noto‘g‘ri ID' });

  const d = await loadRows(req.params.id, req.query);
  if (!d) return res.status(404).json({ error: 'Topilmadi' });

  const done = d.rows.filter((x) => x.r.status === 'submitted');
  const pending = d.rows.filter((x) => x.r.status !== 'submitted');

  // To'ldirish vaqti (daqiqa): boshlanishdan topshirishgacha, 3 soatdan uzunlari hisobga olinmaydi
  const minutes = done
    .map((x) => (new Date(x.r.submitted_at).getTime() - new Date(x.r.started_at || x.r.createdAt).getTime()) / 60000)
    .filter((m) => Number.isFinite(m) && m > 0 && m < 180);

  const overallVals = done.map((x) => x.sc.overall).filter((v: any) => typeof v === 'number') as number[];

  const summary: Record<string, any> = {
    completed: done.length,
    incomplete: pending.length, // TZ: tugallanmaganlar alohida
    employees: new Set(d.rows.map((x) => String(x.employeeId))).size,
    overall: avg(overallVals),
    risk: done.filter((x) => isRisk(x.sc)).length,
    median_minutes: median(minutes),
    avg_progress: avg(pending.map((x) => Math.round((x.sc.answered / Math.max(1, x.sc.total)) * 100))),
    ...blockAverages(done),
    // Umumiy ball taqsimoti: past (<4), o'rta (4–5.5), yuqori (≥5.5)
    distribution: {
      low: overallVals.filter((v) => v < RISK).length,
      mid: overallVals.filter((v) => v >= RISK && v < 5.5).length,
      high: overallVals.filter((v) => v >= 5.5).length,
    },
  };

  // Bo'limlar kesimida
  const byDep: Record<string, Row[]> = {};
  for (const x of d.rows) (byDep[x.snap.department || '—'] ||= []).push(x);
  summary.by_department = Object.entries(byDep)
    .map(([department, xs]) => {
      const fin = xs.filter((x) => x.r.status === 'submitted');
      return {
        department,
        count: fin.length,
        incomplete: xs.length - fin.length,
        risk: fin.filter((x) => isRisk(x.sc)).length,
        overall: avg(fin.map((x) => x.sc.overall).filter((v: any) => v !== null)),
        ...blockAverages(fin),
      };
    })
    .sort((a, b) => b.count + b.incomplete - (a.count + a.incomplete));

  // Navbatlar (takroriy topshirish) bo'yicha dinamika
  const byWave: Record<number, Row[]> = {};
  for (const x of done) (byWave[x.r.wave || 1] ||= []).push(x);
  summary.by_wave = Object.entries(byWave)
    .map(([wave, xs]) => ({
      wave: Number(wave),
      count: xs.length,
      overall: avg(xs.map((x) => x.sc.overall).filter((v: any) => v !== null)),
      ...blockAverages(xs),
    }))
    .sort((a, b) => a.wave - b.wave);

  // Savollar bo'yicha: o'rtacha, javoblar soni va 1–7 taqsimot
  summary.questions = [...d.survey.questions]
    .sort((a: any, b: any) => a.order - b.order)
    .map((q: any) => {
      const vals = done.map((x) => x.sc.byId.get(q.question_id)).filter((v: any) => typeof v === 'number') as number[];
      const dist = [0, 0, 0, 0, 0, 0, 0];
      for (const v of vals) if (v >= 1 && v <= 7) dist[v - 1] += 1;
      return {
        question_id: q.question_id,
        order: q.order,
        block: blockOf(q),
        title_uz: q.title_uz,
        title_ru: q.title_ru,
        avg: avg(vals),
        count: vals.length,
        dist,
      };
    });

  res.json({
    summary,
    rows: d.rows.slice(0, 500).map((x) => ({
      _id: x.r._id,
      employee_id: x.employeeId,
      ...x.snap,
      wave: x.r.wave || 1,
      status: x.r.status,
      started_at: x.r.started_at,
      submitted_at: x.r.submitted_at,
      last_saved_at: x.r.last_saved_at,
      tenure_days: x.tenure,
      answered: x.sc.answered,
      total: x.sc.total,
      progress: Math.round((x.sc.answered / Math.max(1, x.sc.total)) * 100),
      organization: x.sc.organization,
      team: x.sc.team,
      work: x.sc.work,
      overall: x.sc.overall,
      risk: x.r.status === 'submitted' && isRisk(x.sc),
    })),
  });
}));

// Bitta xodimning barcha topshirishlari + har bir savolga javoblari (TZ: solishtirish)
router.get('/:id/compare/:employeeId', h(async (req, res) => {
  if (!validId(req.params.id) || !validId(req.params.employeeId)) {
    return res.status(400).json({ error: 'Noto‘g‘ri ID' });
  }

  const survey: any = await AdaptationSurvey.findById(req.params.id).lean();
  if (!survey) return res.status(404).json({ error: 'Topilmadi' });

  const list: any[] = await AdaptationResponse.find({
    survey: survey._id,
    employee: req.params.employeeId,
  }).sort({ wave: 1 }).lean();

  res.json(list.map((r) => {
    const { byId, ...rest } = scoreResponse(r, survey);
    return {
      wave: r.wave || 1,
      status: r.status,
      submitted_at: r.submitted_at,
      last_saved_at: r.last_saved_at,
      ...rest,
      // o'tkazilgan savol ro'yxatda bo'lmaydi (0 emas)
      answers: [...byId.entries()].map(([question_id, rating]) => ({ question_id, rating })),
    };
  }));
}));

// Excel: 1-varaq — har bir topshirish; 2-varaq — savollar statistikasi
router.get('/:id/export.xlsx', h(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Noto‘g‘ri ID' });

  const d = await loadRows(req.params.id, req.query);
  if (!d) return res.status(404).json({ error: 'Topilmadi' });

  const questions = [...d.survey.questions].sort((a: any, b: any) => a.order - b.order);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Results');

  const fixed = [
    'Employee ID', 'ФИО / F.I.Sh', 'Отдел / Bo‘lim', 'Должность / Lavozim',
    'Дата приёма / Ishga qabul', 'Дата заполнения / Topshirilgan sana', 'Стаж (дн.) / Staj (kun)',
    'Язык / Til', 'Версия / Versiya', 'Волна / Navbat', 'Статус / Holat', 'Отвечено / Javob berilgan',
  ];
  const blockCols = BLOCKS.map((b) => `${b.title_ru} (${b.from}–${b.to})`);

  ws.addRow([...fixed, ...questions.map((q: any) => `Q${q.order}`), ...blockCols, 'Общий средний / Umumiy', 'Внимание / Diqqat']);
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1, xSplit: 2 }];

  const fmt = (v: any) => (v ? new Date(v).toISOString().slice(0, 10) : '');
  // Excel formula-injection himoyasi
  const safe = (v: any) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v ?? '');

  for (const x of d.rows) {
    const done = x.r.status === 'submitted';
    ws.addRow([
      String(x.employeeId),
      safe(x.snap.full_name),
      safe(x.snap.department),
      safe(x.snap.position),
      fmt(x.snap.hire_date),
      fmt(x.r.submitted_at),
      x.tenure ?? '',
      x.snap.language || '',
      x.r.survey_version ?? '',
      x.r.wave || 1,
      done ? 'completed' : 'incomplete',
      x.sc.answered,
      ...questions.map((q: any) => x.sc.byId.get(q.question_id) ?? null), // o'tkazilgan = bo'sh katak, 0 emas
      ...BLOCKS.map((b) => x.sc[b.key]),
      x.sc.overall,
      done && isRisk(x.sc) ? 'да / ha' : '',
    ]);
  }

  ws.columns.forEach((c) => { c.width = 14; });
  ws.getColumn(2).width = 30;
  ws.getColumn(3).width = 22;
  ws.getColumn(4).width = 22;

  // 2-varaq: savollar bo'yicha
  const done = d.rows.filter((x) => x.r.status === 'submitted');
  const qs = wb.addWorksheet('Questions');
  qs.addRow(['№', 'Блок / Blok', 'Утверждение (RU)', 'Fikr (UZ)', 'Ответов / Javoblar', 'Среднее / O‘rtacha', '1', '2', '3', '4', '5', '6', '7']);
  qs.getRow(1).font = { bold: true };
  qs.views = [{ state: 'frozen', ySplit: 1 }];
  for (const q of questions) {
    const vals = done.map((x) => x.sc.byId.get(q.question_id)).filter((v: any) => typeof v === 'number') as number[];
    const dist = [1, 2, 3, 4, 5, 6, 7].map((n) => vals.filter((v) => v === n).length);
    qs.addRow([q.order, blockOf(q), safe(q.title_ru), safe(q.title_uz), vals.length, avg(vals), ...dist]);
  }
  qs.getColumn(3).width = 60;
  qs.getColumn(4).width = 60;

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="adaptation-${new Date().toISOString().slice(0, 10)}.xlsx"`,
  );
  await wb.xlsx.write(res);
  res.end();
}));

export default router;