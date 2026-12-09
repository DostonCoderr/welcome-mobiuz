import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3, Download, RefreshCw, ArrowLeft, CheckCircle2, Clock, Users, AlertTriangle,
  Building2, Briefcase, CalendarDays, Layers, TrendingUp, TrendingDown, History, Languages,
  SlidersHorizontal, X, ChevronDown, ListChecks, Activity, Timer,
  ArrowUpDown, ChevronRight, Sparkles, Filter, type LucideIcon,
} from 'lucide-react';
import {
  getAdaptationReport, downloadAdaptationExcel, getDepartments, getAdaptationSurveyById,
  getAdaptationCompare,
} from '../api';
import PageHeader from '../components/PageHeader';
import Drawer from '../components/ui/Drawer';
import { SearchBox, Segmented, EmptyState, ErrorState, PageSkeleton, Field, selectCls } from '../components/ui/Kit';
import SpotlightCard from '../components/SpotlightCard';
import AnimatedNumber from '../components/AnimatedNumber';
import { useToast } from '../components/Toast';
import { useT } from '../hooks/useT';
import { useHotkey } from '../hooks/useHotkey';

// ==================== TARJIMALAR ====================
const T = {
  uz: {
    eyebrow: 'Adaptatsiya',
    title: 'So‘rovnoma natijalari',
    back: 'Orqaga',
    excel: 'Excel',
    refresh: 'Yangilash',
    searchPh: 'F.I.Sh, bo‘lim yoki lavozim…',
    tabs: { people: 'Xodimlar', departments: 'Bo‘limlar', questions: 'Savollar', dynamics: 'Dinamika' },
    status: { all: 'Hammasi', submitted: 'Yakunlangan', incomplete: 'Tugallanmagan', risk: 'Diqqat talab' },
    sort: { date: 'Eng yangilari', worst: 'Eng past ball', best: 'Eng yuqori ball', name: 'F.I.Sh A→Z', tenure: 'Staj bo‘yicha' },
    view: { grid: 'Kartalar', list: 'Jadval' },
    stats: {
      completed: 'Yakunlangan', incomplete: 'Tugallanmagan', overall: 'Umumiy o‘rtacha', risk: 'Diqqat talab',
      employees: 'xodim', avgProgress: 'o‘rtacha to‘ldirilgan', of7: '7 balldan', ofDone: 'yakunlanganlardan',
    },
    blocks: { organization: 'Tashkilotni tushunish', team: 'Jamoadagi hamkorlik', work: 'O‘z ishini tushunish' },
    blockRange: { organization: '1–12', team: '13–24', work: '25–35' },
    vsPrev: 'oldingi navbatga nisbatan',
    filters: 'Kengaytirilgan filtrlar',
    department: 'Bo‘lim',
    allDeps: 'Barcha bo‘limlar',
    from: 'Sanadan', to: 'Sanagacha',
    tenureMin: 'Staj (kun) dan', tenureMax: 'Staj (kun) gacha',
    wave: 'Navbat', anyWave: 'Barchasi',
    reset: 'Tozalash',
    noDept: 'Bo‘lim ko‘rsatilmagan',
    noName: 'Ism ko‘rsatilmagan',
    days: 'kun',
    min: 'daq',
    shown: (a: number, b: number) => `${a} / ${b} ko‘rsatilmoqda`,
    more: 'Yana ko‘rsatish',
    limitNote: 'Sahifada 500 tagacha yozuv. To‘liq ro‘yxat — Excel faylda.',
    empty: { title: 'Hali javoblar yo‘q', text: 'Xodimlar so‘rovnomani to‘ldirgach, natijalar shu yerda paydo bo‘ladi.' },
    noMatch: { title: 'Hech narsa topilmadi', text: 'Qidiruv yoki filtrlarni o‘zgartirib ko‘ring.' },
    dep: { people: 'xodim', pending: 'jarayonda', risk: 'diqqat', open: 'Xodimlarni ko‘rish' },
    q: {
      weakest: 'Eng past baholangan fikrlar',
      weakestHint: 'Moslashuvda eng ko‘p qiyinchilik tug‘dirayotgan jihatlar',
      all: 'Barcha fikrlar', byOrder: 'Tartib bo‘yicha', byAvg: 'Past balldan',
      answers: 'javob', noData: 'Hali yakunlangan javob yo‘q',
    },
    dyn: {
      dist: 'Umumiy ball taqsimoti',
      low: 'Past (< 4)', mid: 'O‘rta (4–5.5)', high: 'Yuqori (≥ 5.5)',
      waves: 'Navbatlar bo‘yicha', waveHint: 'Takroriy topshirishlar natijasi: moslashuv qanday o‘zgarmoqda',
      oneWave: 'Hozircha faqat 1-navbat. Takroriy topshirishlar paydo bo‘lgach, o‘zgarish shu yerda ko‘rinadi.',
      time: 'To‘ldirish vaqti (median)',
      timeHint: 'Boshlashdan topshirishgacha',
    },
    drawer: {
      dept: 'Bo‘lim', pos: 'Lavozim', hire: 'Ishga qabul', submitted: 'Topshirilgan',
      lang: 'Til', tenure: 'Staj', status: 'Holat', progress: 'To‘ldirilgan',
      scores: 'Bloklar bo‘yicha ball', history: 'Navbatlar', answers: 'Javoblar',
      noAnswers: 'Javoblar yo‘q', skipped: 'javob berilmagan', lowFirst: 'Pastdan', byOrder: 'Tartib',
    },
    legend: 'Ball 1–7 shkalada. 4 dan past — diqqat talab qiladi.',
    exported: 'Excel yuklab olindi',
    exportErr: 'Excel yuklab bo‘lmadi',
  },
  ru: {
    eyebrow: 'Адаптация',
    title: 'Результаты опроса',
    back: 'Назад',
    excel: 'Excel',
    refresh: 'Обновить',
    searchPh: 'ФИО, отдел или должность…',
    tabs: { people: 'Сотрудники', departments: 'Отделы', questions: 'Вопросы', dynamics: 'Динамика' },
    status: { all: 'Все', submitted: 'Завершено', incomplete: 'Не завершено', risk: 'Требуют внимания' },
    sort: { date: 'Сначала новые', worst: 'Низкий балл', best: 'Высокий балл', name: 'ФИО А→Я', tenure: 'По стажу' },
    view: { grid: 'Карточки', list: 'Таблица' },
    stats: {
      completed: 'Завершено', incomplete: 'Не завершено', overall: 'Средний балл', risk: 'Требуют внимания',
      employees: 'сотр.', avgProgress: 'заполнено в среднем', of7: 'из 7', ofDone: 'от завершивших',
    },
    blocks: { organization: 'Понимание организации', team: 'Взаимодействие в команде', work: 'Понимание своей работы' },
    blockRange: { organization: '1–12', team: '13–24', work: '25–35' },
    vsPrev: 'к прошлой волне',
    filters: 'Расширенные фильтры',
    department: 'Отдел',
    allDeps: 'Все отделы',
    from: 'С даты', to: 'По дату',
    tenureMin: 'Стаж (дн.) от', tenureMax: 'Стаж (дн.) до',
    wave: 'Волна', anyWave: 'Все',
    reset: 'Сбросить',
    noDept: 'Отдел не указан',
    noName: 'Имя не указано',
    days: 'дн.',
    min: 'мин',
    shown: (a: number, b: number) => `Показано ${a} из ${b}`,
    more: 'Показать ещё',
    limitNote: 'На странице до 500 записей. Полный список — в Excel.',
    empty: { title: 'Ответов пока нет', text: 'Результаты появятся, когда сотрудники заполнят опрос.' },
    noMatch: { title: 'Ничего не найдено', text: 'Измените поиск или фильтры.' },
    dep: { people: 'сотр.', pending: 'в процессе', risk: 'внимание', open: 'Смотреть сотрудников' },
    q: {
      weakest: 'Самые низкие оценки',
      weakestHint: 'Аспекты, которые вызывают больше всего трудностей в адаптации',
      all: 'Все утверждения', byOrder: 'По порядку', byAvg: 'С низкого балла',
      answers: 'отв.', noData: 'Пока нет завершённых ответов',
    },
    dyn: {
      dist: 'Распределение общего балла',
      low: 'Низкий (< 4)', mid: 'Средний (4–5.5)', high: 'Высокий (≥ 5.5)',
      waves: 'По волнам', waveHint: 'Повторные прохождения: как меняется адаптация',
      oneWave: 'Пока только 1-я волна. Изменения появятся после повторных прохождений.',
      time: 'Время заполнения (медиана)',
      timeHint: 'От начала до отправки',
    },
    drawer: {
      dept: 'Отдел', pos: 'Должность', hire: 'Дата приёма', submitted: 'Дата заполнения',
      lang: 'Язык', tenure: 'Стаж', status: 'Статус', progress: 'Заполнено',
      scores: 'Баллы по блокам', history: 'Волны', answers: 'Ответы',
      noAnswers: 'Ответов нет', skipped: 'без ответа', lowFirst: 'С низкого', byOrder: 'По порядку',
    },
    legend: 'Баллы по шкале 1–7. Ниже 4 — требует внимания.',
    exported: 'Excel скачан',
    exportErr: 'Не удалось скачать Excel',
  },
};

type BlockKey = 'organization' | 'team' | 'work';
const BLOCKS: BlockKey[] = ['organization', 'team', 'work'];
type Tab = 'people' | 'departments' | 'questions' | 'dynamics';
type StatusChip = 'all' | 'submitted' | 'incomplete' | 'risk';
type SortKey = 'date' | 'worst' | 'best' | 'name' | 'tenure';
type View = 'grid' | 'list';

const RISK = 4;
const PAGE = 30;
const f2 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toFixed(2));
const tone = (v: number | null | undefined) =>
  v === null || v === undefined ? 'zinc' : v < RISK ? 'rose' : v < 5.5 ? 'amber' : 'emerald';
const TONE: Record<string, { text: string; bar: string; bg: string; accent: string; hex: string }> = {
  zinc: { text: 'text-zinc-400', bar: 'bg-zinc-600', bg: 'bg-zinc-500/10', accent: 'from-zinc-500', hex: '#71717a' },
  rose: { text: 'text-rose-400', bar: 'bg-rose-500', bg: 'bg-rose-500/10', accent: 'from-rose-500', hex: '#f43f5e' },
  amber: { text: 'text-amber-400', bar: 'bg-amber-400', bg: 'bg-amber-500/10', accent: 'from-amber-400', hex: '#fbbf24' },
  emerald: { text: 'text-emerald-400', bar: 'bg-emerald-400', bg: 'bg-emerald-500/10', accent: 'from-emerald-400', hex: '#34d399' },
};
// 1 dan 7 gacha: qizildan yashilga
const SCALE_COLORS = ['#e11d48', '#f43f5e', '#fb923c', '#a1a1aa', '#a3e635', '#4ade80', '#10b981'];

const EMPTY_FLT = { department: '', from: '', to: '', tenure_min: '', tenure_max: '', status: 'all', wave: '' };

const readPref = <V extends string>(key: string, allowed: readonly V[], fallback: V): V => {
  try {
    const v = localStorage.getItem(key) as V | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
};
const writePref = (key: string, v: string) => {
  try { localStorage.setItem(key, v); } catch { /* */ }
};

const initials = (name?: string) =>
  String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?';

// ---------- Ball chizig'i ----------
function ScoreBar({ value, big }: { value: number | null | undefined; big?: boolean }) {
  const c = TONE[tone(value)];
  const pct = value ? Math.max(0, Math.min(100, ((value - 1) / 6) * 100)) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className={`flex-1 overflow-hidden rounded-full bg-white/[0.06] ${big ? 'h-2' : 'h-1.5'}`}>
        <motion.div
          className={`h-full rounded-full ${c.bar}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        />
      </div>
      <span className={`w-10 text-right font-black tabular-nums ${c.text} ${big ? 'text-sm' : 'text-xs'}`}>{f2(value)}</span>
    </div>
  );
}

function ScoreChip({ value }: { value: number | null | undefined }) {
  const c = TONE[tone(value)];
  return (
    <span className={`inline-flex min-w-[44px] justify-center rounded-lg px-2 py-1 text-xs font-black tabular-nums ${c.bg} ${c.text}`}>
      {f2(value)}
    </span>
  );
}

// ---------- Aylana ko'rsatkich ----------
function Ring({ value, size = 76, stroke = 7 }: { value: number | null | undefined; size?: number; stroke?: number }) {
  const c = TONE[tone(value)];
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const pct = value ? Math.max(0, Math.min(1, (value - 1) / 6)) : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(128,128,128,0.2)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.hex} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={len}
          initial={{ strokeDashoffset: len }}
          animate={{ strokeDashoffset: len * (1 - pct) }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-lg font-black tabular-nums leading-none ${c.text}`}>{value ? value.toFixed(1) : '—'}</span>
        <span className="mt-0.5 text-[9px] font-bold text-zinc-500">/ 7</span>
      </div>
    </div>
  );
}

// ---------- 1–7 taqsimot chizig'i ----------
function DistBar({ dist }: { dist: number[] }) {
  const total = dist.reduce((a, b) => a + b, 0);
  if (!total) return <div className="h-2 rounded-full bg-white/[0.06]" />;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.06]">
      {dist.map((n, i) =>
        n ? (
          <motion.div
            key={i}
            title={`${i + 1}: ${n}`}
            initial={{ width: 0 }}
            animate={{ width: `${(n / total) * 100}%` }}
            transition={{ duration: 0.6, delay: i * 0.03 }}
            style={{ background: SCALE_COLORS[i] }}
          />
        ) : null,
      )}
    </div>
  );
}

// ---------- Statistika kartasi ----------
function StatCard({
  icon: Icon, tint, label, children, hint, onClick, active,
}: {
  icon: LucideIcon; tint: string; label: string; children: ReactNode; hint?: string;
  onClick?: () => void; active?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={!onClick} className="block w-full text-left disabled:cursor-default">
      <SpotlightCard className={`flex h-full items-center gap-4 p-4 transition ${active ? 'ring-1 ring-white/20' : ''}`}>
        <div className={`relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tint}`}>
          <Icon className="h-6 w-6" />
        </div>
        <div className="relative z-10 min-w-0">
          <p className="text-2xl font-black tabular-nums text-white">{children}</p>
          <p className="mt-0.5 truncate text-xs font-semibold text-zinc-400">{label}</p>
          {hint && <p className="truncate text-[11px] text-zinc-500">{hint}</p>}
        </div>
      </SpotlightCard>
    </button>
  );
}

export default function AdaptationResultsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { lang } = useT();
  const L = lang === 'ru' ? 'ru' : 'uz';
  const t = T[L];
  const toast = useToast();

  const [survey, setSurvey] = useState<any>(null);
  const [deps, setDeps] = useState<any[]>([]);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadErr, setLoadErr] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [tab, setTab] = useState<Tab>(() => readPref('adapt_res_tab', ['people', 'departments', 'questions', 'dynamics'] as const, 'people'));
  const [view, setView] = useState<View>(() => readPref('adapt_res_view', ['grid', 'list'] as const, 'grid'));
  const [sort, setSort] = useState<SortKey>(() => readPref('adapt_res_sort', ['date', 'worst', 'best', 'name', 'tenure'] as const, 'date'));
  const [flt, setFlt] = useState<Record<string, string>>(EMPTY_FLT);
  const [risk, setRisk] = useState(false);
  const [q, setQ] = useState('');
  const [showAdv, setShowAdv] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const [qBlock, setQBlock] = useState<'all' | BlockKey>('all');
  const [qSort, setQSort] = useState<'order' | 'avg'>('order');

  const [person, setPerson] = useState<any | null>(null);
  const [history, setHistory] = useState<any[] | null>(null);
  const [wavePick, setWavePick] = useState<number | null>(null);
  const [ansSort, setAnsSort] = useState<'order' | 'low'>('order');

  const searchRef = useRef<HTMLInputElement>(null);
  useHotkey('/', () => searchRef.current?.focus());

  useEffect(() => writePref('adapt_res_tab', tab), [tab]);
  useEffect(() => writePref('adapt_res_view', view), [view]);
  useEffect(() => writePref('adapt_res_sort', sort), [sort]);
  useEffect(() => setLimit(PAGE), [q, risk, sort, flt]);

  // ---------- Yuklash ----------
  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setLoadErr(false);
    try {
      setData(await getAdaptationReport(id, flt));
    } catch {
      setLoadErr(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, flt]);

  useEffect(() => {
    getAdaptationSurveyById(id).then((r) => setSurvey(r?.data || r)).catch(() => {});
    getDepartments().then((d) => setDeps(Array.isArray(d) ? d : d?.data || [])).catch(() => {});
  }, [id]);

  // Filtr o'zgarganda avtomatik qayta yuklanadi (debounce)
  const first = useRef(true);
  useEffect(() => {
    const timer = setTimeout(() => load(!first.current), first.current ? 0 : 350);
    first.current = false;
    return () => clearTimeout(timer);
  }, [load]);

  const setF = (k: string) => (e: any) => setFlt((p) => ({ ...p, [k]: e.target.value }));
  const advCount = ['department', 'from', 'to', 'tenure_min', 'tenure_max', 'wave'].filter((k) => flt[k]).length;
  const anyFilter = advCount > 0 || flt.status !== 'all' || risk || !!q;
  const resetAll = () => { setFlt(EMPTY_FLT); setRisk(false); setQ(''); };

  const exportXlsx = async () => {
    setExporting(true);
    try {
      await downloadAdaptationExcel(id, flt);
      toast.success(t.exported);
    } catch {
      toast.error(t.exportErr);
    } finally {
      setExporting(false);
    }
  };

  // ---------- Ma'lumotlar ----------
  const s = data?.summary;
  const rows: any[] = data?.rows || [];
  const questions: any[] = s?.questions || [];
  const qMap = useMemo(() => new Map(questions.map((x) => [x.question_id, x])), [questions]);
  const qTitle = (x: any) => (L === 'ru' ? x?.title_ru || x?.title_uz : x?.title_uz || x?.title_ru) || '';
  const depLabel = (d?: string) => (d && d !== '—' ? d : t.noDept);
  const nameOf = (r: any) => r?.full_name || t.noName;
  const fmtDate = (v?: string) =>
    v ? new Date(v).toLocaleDateString(L === 'ru' ? 'ru-RU' : 'uz-UZ', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  const statusChip: StatusChip = risk ? 'risk' : (flt.status as StatusChip);
  const pickStatus = (c: StatusChip) => {
    if (c === 'risk') { setRisk(true); setFlt((p) => ({ ...p, status: 'submitted' })); }
    else { setRisk(false); setFlt((p) => ({ ...p, status: c })); }
    setTab('people');
  };

  const list = useMemo(() => {
    const str = q.trim().toLowerCase();
    const filtered = rows.filter((r) => {
      if (risk && !r.risk) return false;
      if (!str) return true;
      return [r.full_name, r.department, r.position].filter(Boolean).join(' ').toLowerCase().includes(str);
    });
    const score = (r: any) => (typeof r.overall === 'number' ? r.overall : null);
    const cmp: Record<SortKey, (a: any, b: any) => number> = {
      date: (a, b) =>
        new Date(b.submitted_at || b.last_saved_at || 0).getTime() - new Date(a.submitted_at || a.last_saved_at || 0).getTime(),
      worst: (a, b) => (score(a) ?? 99) - (score(b) ?? 99),
      best: (a, b) => (score(b) ?? -1) - (score(a) ?? -1),
      name: (a, b) => String(a.full_name || '').localeCompare(String(b.full_name || '')),
      tenure: (a, b) => (a.tenure_days ?? 1e9) - (b.tenure_days ?? 1e9),
    };
    return [...filtered].sort(cmp[sort]);
  }, [rows, q, risk, sort]);

  const waves: any[] = s?.by_wave || [];
  const prevWave = waves.length > 1 ? waves[waves.length - 2] : null;
  const lastWave = waves.length > 1 ? waves[waves.length - 1] : null;

  const weakest = useMemo(
    () => questions.filter((x) => x.avg !== null).sort((a, b) => a.avg - b.avg).slice(0, 5),
    [questions],
  );
  const qList = useMemo(() => {
    const xs = questions.filter((x) => qBlock === 'all' || x.block === qBlock);
    return qSort === 'avg' ? [...xs].sort((a, b) => (a.avg ?? 99) - (b.avg ?? 99)) : xs;
  }, [questions, qBlock, qSort]);

  // ---------- Drawer ----------
  const openPerson = async (r: any) => {
    setPerson(r);
    setHistory(null);
    setWavePick(r.wave || 1);
    try {
      setHistory(await getAdaptationCompare(id, String(r.employee_id)));
    } catch {
      setHistory([]);
    }
  };
  const picked = history?.find((h) => h.wave === wavePick) || history?.[history.length - 1] || null;
  const pickedAnswers = useMemo(() => {
    if (!picked) return [];
    const byId = new Map<string, number>((picked.answers || []).map((a: any) => [a.question_id, a.rating]));
    const xs = questions.map((x) => ({ ...x, rating: byId.get(x.question_id) ?? null }));
    return ansSort === 'low'
      ? [...xs].sort((a, b) => (a.rating ?? 99) - (b.rating ?? 99))
      : xs;
  }, [picked, questions, ansSort]);

  const surveyTitle = survey ? (L === 'ru' ? survey.title_ru : survey.title_uz) : '';
  const completionPct = s && s.completed + s.incomplete > 0 ? Math.round((s.completed / (s.completed + s.incomplete)) * 100) : 0;

  const TABS: { id: Tab; icon: LucideIcon; count?: number }[] = [
    { id: 'people', icon: Users, count: rows.length },
    { id: 'departments', icon: Building2, count: s?.by_department?.length },
    { id: 'questions', icon: ListChecks, count: questions.length },
    { id: 'dynamics', icon: Activity },
  ];

  const statusChips: { id: StatusChip; label: string; count: number; cls: string }[] = [
    { id: 'all', label: t.status.all, count: (s?.completed ?? 0) + (s?.incomplete ?? 0), cls: 'border-violet-500/40 bg-violet-500/15 text-violet-500' },
    { id: 'submitted', label: t.status.submitted, count: s?.completed ?? 0, cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500' },
    { id: 'incomplete', label: t.status.incomplete, count: s?.incomplete ?? 0, cls: 'border-amber-500/40 bg-amber-500/15 text-amber-500' },
    { id: 'risk', label: t.status.risk, count: s?.risk ?? 0, cls: 'border-rose-500/40 bg-rose-500/15 text-rose-500' },
  ];

  // ==================== RENDER ====================
  return (
    <div>
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        subtitle={surveyTitle}
        icon={BarChart3}
        actions={
          <>
            <button onClick={() => navigate('/adaptation-survey')} className="btn btn-ghost">
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">{t.back}</span>
            </button>
            <button onClick={() => load(true)} title={t.refresh} className="btn btn-ghost">
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button onClick={exportXlsx} disabled={exporting} className="btn btn-primary">
              <Download className={`h-4 w-4 ${exporting ? 'animate-bounce' : ''}`} />
              {t.excel}
            </button>
          </>
        }
      />

      {loading ? (
        <PageSkeleton />
      ) : loadErr && !data ? (
        <ErrorState onRetry={() => load()} />
      ) : (
        <div className="space-y-5">
          {/* ================= STATISTIKA ================= */}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard icon={CheckCircle2} tint="bg-emerald-500/10 text-emerald-400" label={t.stats.completed}
              hint={`${completionPct}% · ${s?.employees ?? 0} ${t.stats.employees}`}
              onClick={() => pickStatus('submitted')} active={statusChip === 'submitted'}>
              <AnimatedNumber value={s?.completed ?? 0} />
            </StatCard>
            <StatCard icon={Clock} tint="bg-amber-500/10 text-amber-400" label={t.stats.incomplete}
              hint={s?.avg_progress != null ? `${Math.round(s.avg_progress)}% ${t.stats.avgProgress}` : undefined}
              onClick={() => pickStatus('incomplete')} active={statusChip === 'incomplete'}>
              <AnimatedNumber value={s?.incomplete ?? 0} />
            </StatCard>
            <StatCard icon={TrendingUp} tint="bg-sky-500/10 text-sky-400" label={t.stats.overall} hint={t.stats.of7}>
              <span className={TONE[tone(s?.overall)].text}>{f2(s?.overall)}</span>
            </StatCard>
            <StatCard icon={AlertTriangle} tint="bg-rose-500/10 text-rose-400" label={t.stats.risk}
              hint={s?.completed ? `${Math.round(((s.risk || 0) / s.completed) * 100)}% ${t.stats.ofDone}` : undefined}
              onClick={() => pickStatus('risk')} active={statusChip === 'risk'}>
              <AnimatedNumber value={s?.risk ?? 0} />
            </StatCard>
          </div>

          {/* ================= BLOKLAR ================= */}
          <div className="grid gap-4 md:grid-cols-3">
            {BLOCKS.map((b, i) => {
              const v: number | null = s?.[b] ?? null;
              const c = TONE[tone(v)];
              const delta = prevWave && lastWave && prevWave[b] != null && lastWave[b] != null
                ? Math.round((lastWave[b] - prevWave[b]) * 100) / 100 : null;
              return (
                <motion.div key={b} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                  <SpotlightCard tilt className="group relative h-full overflow-hidden p-5">
                    <div className={`pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${c.accent} to-transparent`} />
                    <div className="relative z-10 flex items-center gap-4">
                      <Ring value={v} />
                      <div className="min-w-0 flex-1">
                        <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-black text-zinc-300">
                          Q {t.blockRange[b]}
                        </span>
                        <p className="mt-2 line-clamp-2 text-sm font-extrabold text-white">{t.blocks[b]}</p>
                        {delta !== null ? (
                          <p className={`mt-1 flex items-center gap-1 text-[11px] font-bold ${delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {delta >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                            {delta > 0 ? '+' : ''}{delta.toFixed(2)}
                            <span className="font-semibold text-zinc-500">{t.vsPrev}</span>
                          </p>
                        ) : v !== null && v < RISK ? (
                          <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-rose-400">
                            <AlertTriangle className="h-3.5 w-3.5" /> {t.status.risk}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </div>
          <p className="-mt-2 flex items-center gap-1.5 text-xs text-zinc-500">
            <Sparkles className="h-3.5 w-3.5" /> {t.legend}
          </p>

          {/* ================= QIDIRUV, FILTRLAR ================= */}
          <div className="card space-y-3 p-4">
            <div className="grid gap-3 lg:grid-cols-[minmax(200px,1fr)_auto_auto_auto]">
              <SearchBox ref={searchRef} value={q} onChange={setQ} placeholder={t.searchPh} />
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className={selectCls}>
                {(Object.keys(t.sort) as SortKey[]).map((k) => <option key={k} value={k}>{t.sort[k]}</option>)}
              </select>
              <Segmented
                value={view}
                onChange={setView}
                options={[
                  { id: 'grid', label: t.view.grid },
                  { id: 'list', label: t.view.list },
                ]}
              />
              <button
                onClick={() => setShowAdv((v) => !v)}
                className={`btn ${showAdv || advCount ? 'btn-primary' : 'btn-ghost'}`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span className="hidden sm:inline">{t.filters}</span>
                {advCount > 0 && <span className="rounded-md bg-white/25 px-1.5 text-[10px] font-black">{advCount}</span>}
                <ChevronDown className={`h-4 w-4 transition ${showAdv ? 'rotate-180' : ''}`} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {statusChips.map((chip) => {
                const active = statusChip === chip.id;
                return (
                  <button
                    key={chip.id}
                    onClick={() => pickStatus(chip.id)}
                    className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                      active ? chip.cls : 'border-white/[0.08] text-zinc-400 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {chip.label}
                    <span className={`rounded-md px-1.5 text-[10px] font-black ${active ? 'bg-white/20 text-white' : 'bg-white/[0.06] text-zinc-500'}`}>
                      {chip.count}
                    </span>
                  </button>
                );
              })}

              {/* Faol filtr belgilari */}
              {flt.department && (
                <span className="flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-500">
                  <Building2 className="h-3.5 w-3.5" /> {flt.department}
                  <button onClick={() => setFlt((p) => ({ ...p, department: '' }))} aria-label="remove"><X className="h-3.5 w-3.5" /></button>
                </span>
              )}
              {anyFilter && (
                <button onClick={resetAll} className="ml-auto flex items-center gap-1 text-xs font-bold text-zinc-400 hover:text-white">
                  <X className="h-3.5 w-3.5" /> {t.reset}
                </button>
              )}
            </div>

            <AnimatePresence initial={false}>
              {showAdv && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="grid gap-3 border-t border-white/[0.06] pt-3 sm:grid-cols-2 lg:grid-cols-6">
                    <div className="lg:col-span-2">
                      <Field label={t.department}>
                        <select value={flt.department} onChange={setF('department')} className={selectCls}>
                          <option value="">{t.allDeps}</option>
                          {deps.map((d) => (
                            <option key={d._id} value={d.name_ru || d.name_uz}>
                              {L === 'ru' ? d.name_ru || d.name_uz : d.name_uz || d.name_ru}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <Field label={t.from}>
                      <input type="date" value={flt.from} onChange={setF('from')} className="input" />
                    </Field>
                    <Field label={t.to}>
                      <input type="date" value={flt.to} min={flt.from || undefined} onChange={setF('to')} className="input" />
                    </Field>
                    <Field label={t.tenureMin}>
                      <input type="number" min={0} value={flt.tenure_min} onChange={setF('tenure_min')} className="input" />
                    </Field>
                    <Field label={t.tenureMax}>
                      <input type="number" min={0} value={flt.tenure_max} onChange={setF('tenure_max')} className="input" />
                    </Field>
                    <Field label={t.wave}>
                      <select value={flt.wave} onChange={setF('wave')} className={selectCls}>
                        <option value="">{t.anyWave}</option>
                        {[1, 2, 3, 4, 5].map((w) => <option key={w} value={String(w)}>#{w}</option>)}
                      </select>
                    </Field>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ================= TABLAR ================= */}
          <div className="flex gap-1 overflow-x-auto rounded-2xl border border-white/[0.06] bg-white/[0.02] p-1">
            {TABS.map(({ id: tid, icon: Icon, count }) => {
              const active = tab === tid;
              return (
                <button
                  key={tid}
                  onClick={() => setTab(tid)}
                  className={`relative flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="results-tab"
                      className="absolute inset-0 rounded-xl bg-gradient-to-br from-[#ff2b3a] to-[#9d0410] shadow-[0_10px_26px_-10px_rgba(255,43,58,0.8)]"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <Icon className="relative h-4 w-4" />
                  <span className="relative">{t.tabs[tid]}</span>
                  {count !== undefined && (
                    <span className={`relative rounded-md px-1.5 text-[10px] font-black ${active ? 'bg-white/20' : 'bg-white/[0.06] text-zinc-500'}`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {/* ================= XODIMLAR ================= */}
            {tab === 'people' && (
              <motion.div key="people" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                {rows.length === 0 ? (
                  <div className="card">
                    <EmptyState
                      icon={anyFilter ? Filter : BarChart3}
                      title={anyFilter ? t.noMatch.title : t.empty.title}
                      text={anyFilter ? t.noMatch.text : t.empty.text}
                      action={anyFilter ? <button onClick={resetAll} className="btn btn-ghost">{t.reset}</button> : undefined}
                    />
                  </div>
                ) : list.length === 0 ? (
                  <div className="card">
                    <EmptyState icon={Filter} title={t.noMatch.title} text={t.noMatch.text}
                      action={<button onClick={resetAll} className="btn btn-ghost">{t.reset}</button>} />
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-xs text-zinc-500">{t.shown(Math.min(limit, list.length), list.length)}</p>

                    {view === 'grid' ? (
                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {list.slice(0, limit).map((r, i) => {
                          const done = r.status === 'submitted';
                          const c = TONE[done ? tone(r.overall) : 'zinc'];
                          return (
                            <motion.div key={r._id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: Math.min(i, 8) * 0.04 }}>
                              <SpotlightCard tilt className="group relative h-full overflow-hidden p-5">
                                <div className={`pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${done ? c.accent : 'from-amber-400'} to-transparent`} />
                                <button onClick={() => openPerson(r)} className="relative z-10 flex h-full w-full flex-col text-left">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="flex min-w-0 items-center gap-3">
                                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff2b3a] to-[#9d0410] text-sm font-black text-white shadow-[0_10px_26px_-10px_rgba(255,43,58,0.7)]">
                                        {initials(r.full_name)}
                                      </div>
                                      <div className="min-w-0">
                                        <p className="flex items-center gap-1.5 truncate font-black text-white">
                                          <span className="truncate">{nameOf(r)}</span>
                                          {r.risk && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />}
                                        </p>
                                        <p className="truncate text-xs text-zinc-500">{r.position || '—'}</p>
                                      </div>
                                    </div>
                                    {done ? <ScoreChip value={r.overall} /> : (
                                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-500">
                                        {r.progress ?? 0}%
                                      </span>
                                    )}
                                  </div>

                                  <div className="mt-4 flex flex-wrap gap-2">
                                    <span className="rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-400">
                                      <Building2 className="mr-1 inline h-3.5 w-3.5" />{depLabel(r.department)}
                                    </span>
                                    {r.tenure_days != null && (
                                      <span className="rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-400">
                                        <CalendarDays className="mr-1 inline h-3.5 w-3.5" />{r.tenure_days} {t.days}
                                      </span>
                                    )}
                                    {r.wave > 1 && (
                                      <span className="rounded-lg bg-violet-500/15 px-2.5 py-1.5 text-[11px] font-black text-violet-500">#{r.wave}</span>
                                    )}
                                  </div>

                                  <div className="mt-4 space-y-2 rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
                                    {done ? BLOCKS.map((b) => (
                                      <div key={b}>
                                        <div className="mb-0.5 text-[11px] text-zinc-500">{t.blocks[b]}</div>
                                        <ScoreBar value={r[b]} />
                                      </div>
                                    )) : (
                                      <>
                                        <div className="flex justify-between text-xs">
                                          <span className="font-semibold text-zinc-400">{t.drawer.progress}</span>
                                          <span className="font-black text-white">{r.answered} / {r.total}</span>
                                        </div>
                                        <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                                          <motion.div className="h-full rounded-full bg-amber-400" initial={{ width: 0 }}
                                            animate={{ width: `${r.progress ?? 0}%` }} transition={{ duration: 0.7 }} />
                                        </div>
                                      </>
                                    )}
                                  </div>

                                  <div className="mt-auto flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px]">
                                    {done ? (
                                      <span className="flex items-center gap-1 font-bold text-emerald-400">
                                        <CheckCircle2 className="h-3.5 w-3.5" /> {fmtDate(r.submitted_at)}
                                      </span>
                                    ) : (
                                      <span className="flex items-center gap-1 font-bold text-amber-400">
                                        <Clock className="h-3.5 w-3.5" /> {fmtDate(r.last_saved_at)}
                                      </span>
                                    )}
                                    <span className="flex items-center gap-0.5 font-bold text-zinc-500 transition group-hover:text-white">
                                      {t.drawer.answers} <ChevronRight className="h-3.5 w-3.5" />
                                    </span>
                                  </div>
                                </button>
                              </SpotlightCard>
                            </motion.div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="card overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[960px] text-sm">
                            <thead>
                              <tr className="border-b border-white/[0.07] bg-white/[0.03] text-left text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                                <th className="p-4">{t.tabs.people}</th>
                                <th className="p-4">{t.drawer.status}</th>
                                {BLOCKS.map((b) => <th key={b} className="p-4 text-center">{t.blockRange[b]}</th>)}
                                <th className="p-4 text-center">Σ</th>
                                <th className="p-4">{t.drawer.tenure}</th>
                                <th className="p-4">{t.drawer.submitted}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {list.slice(0, limit).map((r) => {
                                const done = r.status === 'submitted';
                                return (
                                  <tr key={r._id} onClick={() => openPerson(r)}
                                    className="cursor-pointer border-b border-white/[0.05] last:border-0 hover:bg-white/[0.04]">
                                    <td className="max-w-[320px] p-4">
                                      <div className="flex items-center gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff2b3a] to-[#9d0410] text-xs font-black text-white">
                                          {initials(r.full_name)}
                                        </div>
                                        <div className="min-w-0">
                                          <p className="flex items-center gap-1.5 truncate font-extrabold text-white">
                                            {nameOf(r)}
                                            {r.risk && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />}
                                          </p>
                                          <p className="truncate text-xs text-zinc-500">
                                            {[depLabel(r.department), r.position].filter(Boolean).join(' · ')}
                                          </p>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="p-4">
                                      {done ? (
                                        <span className="badge bg-emerald-500/15 text-emerald-400">
                                          <CheckCircle2 className="h-3 w-3" /> {t.status.submitted}
                                        </span>
                                      ) : (
                                        <span className="badge bg-amber-500/15 text-amber-400">
                                          <Clock className="h-3 w-3" /> {r.answered}/{r.total}
                                        </span>
                                      )}
                                      {r.wave > 1 && <span className="badge ml-1 bg-violet-500/15 text-violet-500">#{r.wave}</span>}
                                    </td>
                                    {BLOCKS.map((b) => <td key={b} className="p-4 text-center"><ScoreChip value={r[b]} /></td>)}
                                    <td className="p-4 text-center"><ScoreChip value={r.overall} /></td>
                                    <td className="p-4 text-xs text-zinc-400">{r.tenure_days != null ? `${r.tenure_days} ${t.days}` : '—'}</td>
                                    <td className="p-4 text-xs text-zinc-400">{fmtDate(r.submitted_at || r.last_saved_at)}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {list.length > limit && (
                      <div className="flex justify-center">
                        <button onClick={() => setLimit((n) => n + PAGE)} className="btn btn-ghost">
                          <ChevronDown className="h-4 w-4" /> {t.more} ({list.length - limit})
                        </button>
                      </div>
                    )}
                    {rows.length >= 500 && <p className="text-center text-xs text-zinc-500">{t.limitNote}</p>}
                  </div>
                )}
              </motion.div>
            )}

            {/* ================= BO'LIMLAR ================= */}
            {tab === 'departments' && (
              <motion.div key="departments" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                {!s?.by_department?.length ? (
                  <div className="card"><EmptyState icon={Building2} title={t.empty.title} text={t.empty.text} /></div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {s.by_department.map((d: any, i: number) => {
                      const c = TONE[tone(d.overall)];
                      return (
                        <motion.div key={d.department} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: Math.min(i, 8) * 0.04 }}>
                          <SpotlightCard tilt className="group relative h-full overflow-hidden p-5">
                            <div className={`pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${c.accent} to-transparent`} />
                            <div className="relative z-10 flex h-full flex-col">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-700 shadow-lg shadow-sky-900/20">
                                  <Building2 className="h-6 w-6 text-white" />
                                </div>
                                <Ring value={d.overall} size={58} stroke={6} />
                              </div>
                              <h3 className="mt-4 line-clamp-2 text-lg font-black text-white">{depLabel(d.department)}</h3>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-500">
                                  <Users className="mr-1 inline h-3.5 w-3.5" />{d.count} {t.dep.people}
                                </span>
                                {d.incomplete > 0 && (
                                  <span className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-500">
                                    <Clock className="mr-1 inline h-3.5 w-3.5" />{d.incomplete} {t.dep.pending}
                                  </span>
                                )}
                                {d.risk > 0 && (
                                  <span className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-500">
                                    <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />{d.risk} {t.dep.risk}
                                  </span>
                                )}
                              </div>
                              <div className="mt-4 space-y-2 rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
                                {BLOCKS.map((b) => (
                                  <div key={b}>
                                    <div className="mb-0.5 text-[11px] text-zinc-500">{t.blocks[b]}</div>
                                    <ScoreBar value={d[b]} />
                                  </div>
                                ))}
                              </div>
                              <button
                                onClick={() => {
                                  setFlt((p) => ({ ...p, department: d.department === '—' ? '' : d.department }));
                                  setTab('people');
                                }}
                                className="btn btn-ghost mt-4 w-full justify-center !py-2 text-xs"
                              >
                                {t.dep.open} <ChevronRight className="h-4 w-4" />
                              </button>
                            </div>
                          </SpotlightCard>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {/* ================= SAVOLLAR ================= */}
            {tab === 'questions' && (
              <motion.div key="questions" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                className="space-y-4">
                {!s?.completed ? (
                  <div className="card"><EmptyState icon={ListChecks} title={t.q.noData} text={t.empty.text} /></div>
                ) : (
                  <>
                    {weakest.length > 0 && (
                      <SpotlightCard className="relative overflow-hidden p-5">
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-rose-500 to-transparent" />
                        <div className="relative z-10">
                          <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-300">
                            <TrendingDown className="h-4 w-4 text-rose-400" /> {t.q.weakest}
                          </h3>
                          <p className="mt-1 text-xs text-zinc-500">{t.q.weakestHint}</p>
                          <div className="mt-4 space-y-2">
                            {weakest.map((x, i) => (
                              <div key={x.question_id} className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-xs font-black text-rose-500">
                                  {i + 1}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="line-clamp-2 text-sm font-semibold text-white">
                                    <span className="mr-1 text-zinc-500">Q{x.order}.</span>{qTitle(x)}
                                  </p>
                                  <p className="text-[11px] text-zinc-500">{t.blocks[x.block as BlockKey] || x.block}</p>
                                </div>
                                <ScoreChip value={x.avg} />
                              </div>
                            ))}
                          </div>
                        </div>
                      </SpotlightCard>
                    )}

                    <div className="card overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-4">
                        <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-400">
                          <ListChecks className="h-4 w-4 text-violet-400" /> {t.q.all}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2">
                          {(['all', ...BLOCKS] as const).map((b) => (
                            <button key={b} onClick={() => setQBlock(b)}
                              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                                qBlock === b ? 'border-violet-500/40 bg-violet-500/15 text-violet-500' : 'border-white/[0.08] text-zinc-400 hover:text-white'
                              }`}>
                              {b === 'all' ? t.status.all : `Q ${t.blockRange[b]}`}
                            </button>
                          ))}
                          <button onClick={() => setQSort((v) => (v === 'order' ? 'avg' : 'order'))} className="btn btn-ghost !px-3 !py-1 text-xs">
                            <ArrowUpDown className="h-3.5 w-3.5" /> {qSort === 'order' ? t.q.byOrder : t.q.byAvg}
                          </button>
                        </div>
                      </div>
                      <div className="divide-y divide-white/[0.05]">
                        {qList.map((x) => (
                          <div key={x.question_id} className="grid gap-3 p-4 md:grid-cols-[1fr_220px_auto] md:items-center">
                            <div className="flex min-w-0 gap-3">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-[11px] font-black text-zinc-300">
                                {x.order}
                              </span>
                              <p className="text-sm text-zinc-200">{qTitle(x)}</p>
                            </div>
                            <div>
                              <DistBar dist={x.dist || []} />
                              <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
                                <span>1</span><span>{x.count} {t.q.answers}</span><span>7</span>
                              </div>
                            </div>
                            <div className="text-right"><ScoreChip value={x.avg} /></div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </motion.div>
            )}

            {/* ================= DINAMIKA ================= */}
            {tab === 'dynamics' && (
              <motion.div key="dynamics" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                className="space-y-4">
                <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
                  {/* Taqsimot */}
                  <SpotlightCard className="p-5">
                    <div className="relative z-10">
                      <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-400">
                        <BarChart3 className="h-4 w-4 text-sky-400" /> {t.dyn.dist}
                      </h3>
                      {(() => {
                        const dd = s?.distribution || { low: 0, mid: 0, high: 0 };
                        const total = dd.low + dd.mid + dd.high;
                        const parts = [
                          { k: 'low', v: dd.low, label: t.dyn.low, cls: 'bg-rose-500', text: 'text-rose-400' },
                          { k: 'mid', v: dd.mid, label: t.dyn.mid, cls: 'bg-amber-400', text: 'text-amber-400' },
                          { k: 'high', v: dd.high, label: t.dyn.high, cls: 'bg-emerald-400', text: 'text-emerald-400' },
                        ];
                        return (
                          <>
                            <div className="mt-5 flex h-4 overflow-hidden rounded-full bg-white/[0.06]">
                              {total > 0 && parts.map((p) => p.v ? (
                                <motion.div key={p.k} className={p.cls} initial={{ width: 0 }}
                                  animate={{ width: `${(p.v / total) * 100}%` }} transition={{ duration: 0.8 }} />
                              ) : null)}
                            </div>
                            <div className="mt-4 grid grid-cols-3 gap-3">
                              {parts.map((p) => (
                                <div key={p.k} className="rounded-xl bg-white/[0.04] p-3">
                                  <p className={`text-2xl font-black tabular-nums ${p.text}`}>{p.v}</p>
                                  <p className="text-[11px] font-semibold text-zinc-400">{p.label}</p>
                                  <p className="text-[10px] text-zinc-500">{total ? Math.round((p.v / total) * 100) : 0}%</p>
                                </div>
                              ))}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  </SpotlightCard>

                  {/* Vaqt */}
                  <SpotlightCard className="flex flex-col justify-center p-5">
                    <div className="relative z-10">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/10">
                        <Timer className="h-6 w-6 text-violet-400" />
                      </div>
                      <p className="mt-4 text-3xl font-black text-white">
                        {s?.median_minutes != null ? s.median_minutes : '—'}
                        <span className="ml-1 text-base font-bold text-zinc-500">{t.min}</span>
                      </p>
                      <p className="mt-1 text-sm font-semibold text-zinc-300">{t.dyn.time}</p>
                      <p className="text-xs text-zinc-500">{t.dyn.timeHint}</p>
                    </div>
                  </SpotlightCard>
                </div>

                {/* Navbatlar */}
                <div className="card p-5">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-400">
                    <History className="h-4 w-4 text-violet-400" /> {t.dyn.waves}
                  </h3>
                  <p className="mt-1 text-xs text-zinc-500">{t.dyn.waveHint}</p>
                  {waves.length <= 1 ? (
                    <p className="mt-4 rounded-xl bg-white/[0.04] p-4 text-sm text-zinc-400">{t.dyn.oneWave}</p>
                  ) : (
                    <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {waves.map((w, i) => {
                        const prev = i > 0 ? waves[i - 1] : null;
                        return (
                          <div key={w.wave} className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4">
                            <div className="mb-3 flex items-center justify-between">
                              <span className="rounded-lg bg-violet-500/15 px-2 py-1 text-xs font-black text-violet-500">
                                {t.wave} #{w.wave}
                              </span>
                              <span className="text-xs text-zinc-500"><Users className="mr-1 inline h-3.5 w-3.5" />{w.count}</span>
                            </div>
                            <div className="space-y-2">
                              {BLOCKS.map((b) => {
                                const d = prev && prev[b] != null && w[b] != null ? w[b] - prev[b] : null;
                                return (
                                  <div key={b}>
                                    <div className="mb-0.5 flex justify-between text-[11px] text-zinc-500">
                                      <span>{t.blocks[b]}</span>
                                      {d !== null && (
                                        <span className={d >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                          {d > 0 ? '+' : ''}{d.toFixed(2)}
                                        </span>
                                      )}
                                    </div>
                                    <ScoreBar value={w[b]} />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* ============ Xodim tafsiloti (drawer) ============ */}
      <Drawer open={!!person} onClose={() => setPerson(null)} title={person ? nameOf(person) : ''}>
        {person && (
          <div className="space-y-5">
            {/* Sarlavha */}
            <div className="flex items-center gap-4 rounded-2xl bg-white/[0.04] p-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff2b3a] to-[#9d0410] text-lg font-black text-white">
                {initials(person.full_name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-black text-white">{nameOf(person)}</p>
                <p className="truncate text-xs text-zinc-500">{[depLabel(person.department), person.position].filter(Boolean).join(' · ')}</p>
              </div>
              {person.status === 'submitted' ? <Ring value={person.overall} size={60} stroke={6} /> : (
                <span className="badge bg-amber-500/15 text-amber-400"><Clock className="h-3 w-3" /> {person.progress ?? 0}%</span>
              )}
            </div>

            {person.risk && (
              <div className="flex items-start gap-2 rounded-2xl bg-rose-500/10 p-3 text-sm font-bold text-rose-500">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t.legend}
              </div>
            )}

            <div className="rounded-2xl bg-white/[0.04] p-4">
              <p className="label">{t.drawer.scores}</p>
              <div className="space-y-3">
                {BLOCKS.map((b) => (
                  <div key={b}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-bold text-zinc-300">{t.blocks[b]}</span>
                      <span className="text-zinc-500">Q {t.blockRange[b]}</span>
                    </div>
                    <ScoreBar value={(picked && picked[b] !== undefined ? picked[b] : person[b]) as number | null} big />
                  </div>
                ))}
              </div>
            </div>

            <div className="divide-y divide-white/[0.06] rounded-2xl bg-white/[0.04] text-sm">
              {[
                [Building2, t.drawer.dept, depLabel(person.department)],
                [Briefcase, t.drawer.pos, person.position || '—'],
                [CalendarDays, t.drawer.hire, fmtDate(person.hire_date)],
                [CheckCircle2, t.drawer.submitted, fmtDate(person.submitted_at)],
                [Clock, t.drawer.tenure, person.tenure_days != null ? `${person.tenure_days} ${t.days}` : '—'],
                [Languages, t.drawer.lang, String(person.language || '—').toUpperCase()],
                [Layers, t.drawer.progress, `${person.answered} / ${person.total}`],
              ].map(([Icon, label, value]: any) => (
                <div key={label} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="flex items-center gap-2 text-zinc-400"><Icon className="h-4 w-4" /> {label}</span>
                  <span className="text-right font-bold text-white">{value}</span>
                </div>
              ))}
            </div>

            {/* Navbatlar */}
            {history && history.length > 1 && (
              <div className="rounded-2xl bg-white/[0.04] p-4">
                <p className="label flex items-center gap-2"><History className="h-4 w-4" /> {t.drawer.history}</p>
                <div className="flex flex-wrap gap-2">
                  {history.map((h: any) => (
                    <button key={h.wave} onClick={() => setWavePick(h.wave)}
                      className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                        (picked?.wave === h.wave) ? 'border-violet-500/40 bg-violet-500/15' : 'border-white/[0.08] hover:bg-white/5'
                      }`}>
                      <span className="block font-black text-white">#{h.wave} · {f2(h.overall)}</span>
                      <span className="text-zinc-500">{fmtDate(h.submitted_at || h.last_saved_at)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Javoblar */}
            <div className="rounded-2xl bg-white/[0.04] p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="label !mb-0 flex items-center gap-2"><ListChecks className="h-4 w-4" /> {t.drawer.answers}</p>
                <button onClick={() => setAnsSort((v) => (v === 'order' ? 'low' : 'order'))}
                  className="flex items-center gap-1 text-[11px] font-bold text-zinc-400 hover:text-white">
                  <ArrowUpDown className="h-3.5 w-3.5" /> {ansSort === 'order' ? t.drawer.byOrder : t.drawer.lowFirst}
                </button>
              </div>
              {history === null ? (
                <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 rounded-xl" />)}</div>
              ) : !pickedAnswers.length ? (
                <p className="text-xs text-zinc-500">{t.drawer.noAnswers}</p>
              ) : (
                <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
                  {pickedAnswers.map((x) => {
                    const low = typeof x.rating === 'number' && x.rating < RISK;
                    return (
                      <div key={x.question_id}
                        className={`flex items-start gap-3 rounded-xl p-2.5 ${low ? 'bg-rose-500/10' : 'bg-white/[0.03]'}`}>
                        <span className="mt-0.5 w-7 shrink-0 text-[11px] font-black text-zinc-500">Q{x.order}</span>
                        <p className="min-w-0 flex-1 text-xs leading-5 text-zinc-300">{qTitle(qMap.get(x.question_id) || x)}</p>
                        {typeof x.rating === 'number' ? (
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black text-white"
                            style={{ background: SCALE_COLORS[x.rating - 1] }}>
                            {x.rating}
                          </span>
                        ) : (
                          <span className="shrink-0 text-[10px] italic text-zinc-600">{t.drawer.skipped}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}