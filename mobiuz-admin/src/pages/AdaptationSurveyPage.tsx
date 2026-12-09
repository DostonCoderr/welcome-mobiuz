import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type FormEvent,
    type KeyboardEvent,
} from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    ClipboardList,
    Plus,
    Download,
    Pencil,
    Trash2,
    Eye,
    Copy,
    Users,
    BarChart3,
    FileText,
    CalendarDays,
    X,
    Star,
    MessageSquare,
    ListChecks,
    Play,
    Pause,
    Sparkles,
    AlertCircle,
    CheckCircle2,
    Archive,
    ArchiveRestore,
    ArrowUp,
    ArrowDown,
    ChevronDown,
    ChevronUp,
    Clock,
    LayoutTemplate,
    Languages,
    Settings2,
    Info,
    RefreshCw,
    Send,
    Repeat,
    Timer,
    ChevronRight,
    Layers,
    TrendingUp,
    ArrowRight,
    type LucideIcon,
} from 'lucide-react';

import PageHeader from '../components/PageHeader';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
    SearchBox,
    Segmented,
    EmptyState,
    Field,
    selectCls,
} from '../components/ui/Kit';
import SpotlightCard from '../components/SpotlightCard';
import AnimatedNumber from '../components/AnimatedNumber';
import { useToast } from '../components/Toast';
import { useT } from '../hooks/useT';
import { useHotkey } from '../hooks/useHotkey';
import { downloadCSV } from '../utils/format';

import {
    getAdaptationSurveys,
    createAdaptationSurvey,
    updateAdaptationSurvey,
    updateAdaptationSurveyStatus,
    duplicateAdaptationSurvey,
    deleteAdaptationSurvey,
    getAdaptationSurveyResponses,
    getAdaptationSurveyStatistics,
    createOrgSocializationTemplate,
    downloadAdaptationExcel,
    type AdaptationSurveyPayload,
} from '../api/index';

// =====================================================
// TYPES
// =====================================================

type Lang = 'uz' | 'ru';
type Status = 'draft' | 'active' | 'completed' | 'archived';
type QuestionType = 'text' | 'rating' | 'single' | 'multiple';
type View = 'grid' | 'list';
type FilterStatus = 'all' | Status;
type FormTab = 'basic' | 'questions' | 'settings';
type ResponsesTab = 'stats' | 'answers';

const SORT_KEYS = ['newest', 'deadline', 'responses', 'name'] as const;
type SortKey = (typeof SORT_KEYS)[number];

type Tr = (uz: string, ru: string) => string;

interface Option {
    value: string;
    uz: string;
    ru: string;
}

interface Question {
    id: string;
    block: string;
    type: QuestionType;
    required: boolean;
    title_uz: string;
    title_ru: string;
    description_uz: string;
    description_ru: string;
    min_rating: number;
    max_rating: number;
    options: Option[];
}

interface Survey {
    id: string;
    title_uz: string;
    title_ru: string;
    description_uz: string;
    description_ru: string;
    audience: string;
    status: Status;
    questions: Question[];
    createdAt: string;
    startDate: string;
    deadline: string;
    targetDays: number[];
    allowEdit: boolean;
    version: number;
    responses: number;
    drafts: number;
    target: number;
    tz: TzSettings;
}

interface SurveyForm {
    title_uz: string;
    title_ru: string;
    description_uz: string;
    description_ru: string;
    audience: string;
    startDate: string;
    deadline: string;
    targetDays: number[];
    allowEdit: boolean;
    questions: Question[];
    tz: TzSettings;
}

// ---------- TZ: ko'rsatma, maqsad, taklif, takrorlash ----------
interface TzSettings {
    instruction_uz: string;
    instruction_ru: string;
    purpose_uz: string;
    purpose_ru: string;
    inviteEnabled: boolean;
    daysAfterHire: number;
    reminderDays: string; // "3,7"
    maxReminders: number;
    repeatAllowed: boolean;
    repeatAfterDays: number;
    scaleLabels: Array<{ value: number; uz: string; ru: string }>; // serverdan keladi, o'zgarishsiz qaytadi
}

const DEFAULT_TZ: TzSettings = {
    instruction_uz: '',
    instruction_ru: '',
    purpose_uz: '',
    purpose_ru: '',
    inviteEnabled: false,
    daysAfterHire: 30,
    reminderDays: '3,7',
    maxReminders: 2,
    repeatAllowed: false,
    repeatAfterDays: 30,
    scaleLabels: [],
};

const tzFromApi = (item: any): TzSettings => ({
    instruction_uz: item.instruction_uz || '',
    instruction_ru: item.instruction_ru || '',
    purpose_uz: item.purpose_uz || '',
    purpose_ru: item.purpose_ru || '',
    inviteEnabled: item.invitation?.enabled === true,
    daysAfterHire: Number(item.invitation?.days_after_hire ?? 30),
    reminderDays: (item.invitation?.reminder_after_days ?? [3, 7]).join(','),
    maxReminders: Number(item.invitation?.max_reminders ?? 2),
    repeatAllowed: item.repeat_allowed === true,
    repeatAfterDays: Number(item.repeat_after_days ?? 30),
    scaleLabels: Array.isArray(item.scale_labels)
        ? item.scale_labels.map((l: any) => ({ value: Number(l.value), uz: l.uz || '', ru: l.ru || '' }))
        : [],
});

const tzToPayload = (z: TzSettings) => ({
    instruction_uz: z.instruction_uz.trim(),
    instruction_ru: z.instruction_ru.trim(),
    purpose_uz: z.purpose_uz.trim(),
    purpose_ru: z.purpose_ru.trim(),
    scale_labels: z.scaleLabels,
    invitation: {
        enabled: z.inviteEnabled,
        days_after_hire: Math.max(0, Math.trunc(z.daysAfterHire) || 0),
        reminder_after_days: z.reminderDays
            .split(',')
            .map((x) => Number(x.trim()))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 60),
        max_reminders: Math.max(0, Math.trunc(z.maxReminders) || 0),
    },
    repeat_allowed: z.repeatAllowed,
    repeat_after_days: Math.max(1, Math.trunc(z.repeatAfterDays) || 30),
});

type ConfirmState =
    | { kind: 'delete'; survey: Survey }
    | { kind: 'status'; survey: Survey; status: Status }
    | { kind: 'discard' }
    | null;

interface TemplateQuestion {
    type: QuestionType;
    required: boolean;
    uz: string;
    ru: string;
    max?: number;
    options?: Array<[string, string]>;
}

interface Template {
    id: string;
    name_uz: string;
    name_ru: string;
    hint_uz: string;
    hint_ru: string;
    title_uz: string;
    title_ru: string;
    description_uz: string;
    description_ru: string;
    targetDays: number[];
    questions: TemplateQuestion[];
}

// =====================================================
// CONSTANTS
// =====================================================

const statusStyle: Record<Status, string> = {
    draft: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    active: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    completed: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
    archived: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
};

const statusAccent: Record<Status, string> = {
    draft: 'from-amber-400/70',
    active: 'from-emerald-400/70',
    completed: 'from-sky-400/70',
    archived: 'from-zinc-500/50',
};

const typeTone: Record<QuestionType, string> = {
    text: 'border-l-sky-400/60',
    rating: 'border-l-amber-400/60',
    single: 'border-l-violet-400/60',
    multiple: 'border-l-emerald-400/60',
};

const TARGET_DAY_OPTIONS = [7, 14, 30, 60, 90];
const RATING_SCALES = [3, 5, 7];

const TEMPLATES: Template[] = [
    {
        id: 'week1',
        name_uz: 'Birinchi hafta',
        name_ru: 'Первая неделя',
        hint_uz: '7 kunlik fikr-mulohaza',
        hint_ru: 'Обратная связь за 7 дней',
        title_uz: 'Birinchi hafta: dastlabki taassurotlar',
        title_ru: 'Первая неделя: первые впечатления',
        description_uz:
            'Ishga kirganingizga bir hafta bo‘ldi. Fikringiz adaptatsiya jarayonini yaxshilashga yordam beradi.',
        description_ru:
            'Прошла неделя с начала работы. Ваше мнение поможет улучшить процесс адаптации.',
        targetDays: [7],
        questions: [
            {
                type: 'rating',
                required: true,
                uz: 'Birinchi hafta taassurotlaringiz qanday?',
                ru: 'Какие у вас впечатления от первой недели?',
            },
            {
                type: 'rating',
                required: true,
                uz: 'Jamoa sizni qanchalik iliq kutib oldi?',
                ru: 'Насколько тепло вас встретила команда?',
            },
            {
                type: 'single',
                required: true,
                uz: 'Vazifalaringiz sizga tushunarlimi?',
                ru: 'Понятны ли вам ваши задачи?',
                options: [
                    ['Ha, to‘liq', 'Да, полностью'],
                    ['Qisman', 'Частично'],
                    ['Yo‘q', 'Нет'],
                ],
            },
            {
                type: 'multiple',
                required: false,
                uz: 'Qaysi jihatlarda yordam kerak?',
                ru: 'В чём вам нужна помощь?',
                options: [
                    ['Ish joyi va jihozlar', 'Рабочее место и оборудование'],
                    ['Ichki tizimlarga kirish', 'Доступ к внутренним системам'],
                    ['Vazifalarni tushunish', 'Понимание задач'],
                    ['Jamoa bilan tanishuv', 'Знакомство с командой'],
                ],
            },
            {
                type: 'text',
                required: false,
                uz: 'Qo‘shimcha fikr va takliflaringiz',
                ru: 'Дополнительные комментарии и предложения',
            },
        ],
    },
    {
        id: 'month1',
        name_uz: 'Birinchi oy',
        name_ru: 'Первый месяц',
        hint_uz: '30 kunlik baholash',
        hint_ru: 'Оценка за 30 дней',
        title_uz: 'Birinchi oy: moslashuv natijalari',
        title_ru: 'Первый месяц: итоги адаптации',
        description_uz:
            'Bir oy davomidagi ish tajribangiz asosida jarayonni baholang.',
        description_ru:
            'Оцените процесс адаптации по итогам первого месяца работы.',
        targetDays: [30],
        questions: [
            {
                type: 'rating',
                required: true,
                uz: 'Ish jarayoniga moslashuvingizni qanday baholaysiz?',
                ru: 'Как вы оцениваете свою адаптацию к рабочему процессу?',
            },
            {
                type: 'rating',
                required: true,
                uz: 'Rahbaringiz bilan muloqot sifati qanday?',
                ru: 'Каково качество общения с руководителем?',
            },
            {
                type: 'single',
                required: true,
                uz: 'Kompaniya madaniyati kutganingizga mos keldimi?',
                ru: 'Соответствует ли корпоративная культура вашим ожиданиям?',
                options: [
                    ['Ha', 'Да'],
                    ['Qisman', 'Частично'],
                    ['Yo‘q', 'Нет'],
                ],
            },
            {
                type: 'rating',
                required: false,
                uz: 'O‘quv materiallari va treninglar foydali bo‘ldimi?',
                ru: 'Были ли полезны обучающие материалы и тренинги?',
            },
            {
                type: 'text',
                required: false,
                uz: 'Nimani yaxshilash mumkin?',
                ru: 'Что можно улучшить?',
            },
        ],
    },
    {
        id: 'day90',
        name_uz: 'Adaptatsiya yakuni',
        name_ru: 'Итоги адаптации',
        hint_uz: '90 kunlik yakuniy',
        hint_ru: 'Итоговый, 90 дней',
        title_uz: 'Adaptatsiya yakuni: 90 kunlik so‘rovnoma',
        title_ru: 'Итоги адаптации: опрос за 90 дней',
        description_uz:
            'Uch oy o‘tdi. Umumiy tajribangizni baholab, takliflaringizni qoldiring.',
        description_ru:
            'Прошло три месяца. Оцените общий опыт и оставьте свои предложения.',
        targetDays: [90],
        questions: [
            {
                type: 'rating',
                required: true,
                uz: 'Kompaniyada ishlashdan umumiy mamnunligingiz',
                ru: 'Общая удовлетворённость работой в компании',
            },
            {
                type: 'single',
                required: true,
                uz: 'Kompaniyada uzoq muddat ishlashni rejalashtiryapsizmi?',
                ru: 'Планируете ли вы работать в компании долгосрочно?',
                options: [
                    ['Ha', 'Да'],
                    ['Hali bilmayman', 'Пока не знаю'],
                    ['Yo‘q', 'Нет'],
                ],
            },
            {
                type: 'rating',
                required: true,
                uz: 'Kasbiy rivojlanish imkoniyatlari qanday?',
                ru: 'Как вы оцениваете возможности профессионального развития?',
            },
            {
                type: 'multiple',
                required: false,
                uz: 'Sizga eng yoqqan jihatlar',
                ru: 'Что вам нравится больше всего?',
                options: [
                    ['Jamoa', 'Команда'],
                    ['Rahbariyat', 'Руководство'],
                    ['Ish sharoitlari', 'Условия работы'],
                    ['O‘qish imkoniyatlari', 'Возможности обучения'],
                    ['Ish haqi va imtiyozlar', 'Зарплата и льготы'],
                ],
            },
            {
                type: 'text',
                required: false,
                uz: 'Welcome Book va adaptatsiya jarayoni bo‘yicha takliflaringiz',
                ru: 'Ваши предложения по Welcome Book и процессу адаптации',
            },
        ],
    },
];

// =====================================================
// HELPERS
// =====================================================

const makeTr = (lang: Lang): Tr => (uz, ru) => (lang === 'ru' ? ru : uz);

const pick = (lang: Lang, uz: string, ru: string) =>
    lang === 'ru' ? ru || uz : uz || ru;

const isChoice = (type: QuestionType) => type === 'single' || type === 'multiple';

const rid = () => Math.random().toString(36).slice(2, 8);
const uid = () => `${Date.now().toString(36)}-${rid()}`;

const newOption = (uz = '', ru = ''): Option => ({
    value: `opt_${rid()}${rid()}`,
    uz,
    ru,
});

const blankQuestion = (type: QuestionType = 'text'): Question => ({
    id: uid(),
    block: '',
    type,
    required: true,
    title_uz: '',
    title_ru: '',
    description_uz: '',
    description_ru: '',
    min_rating: 1,
    max_rating: 7,
    options: isChoice(type) ? [newOption(), newOption()] : [],
});

const emptyForm = (): SurveyForm => ({
    title_uz: '',
    title_ru: '',
    description_uz: '',
    description_ru: '',
    audience: 'new_employees',
    startDate: '',
    deadline: '',
    targetDays: [7, 30, 60, 90],
    allowEdit: true,
    questions: [],
    tz: { ...DEFAULT_TZ },
});

const formFromSurvey = (s: Survey): SurveyForm => ({
    title_uz: s.title_uz,
    title_ru: s.title_ru,
    description_uz: s.description_uz,
    description_ru: s.description_ru,
    audience: s.audience,
    startDate: s.startDate,
    deadline: s.deadline,
    targetDays: [...s.targetDays],
    allowEdit: s.allowEdit,
    tz: { ...s.tz, scaleLabels: s.tz.scaleLabels.map((l) => ({ ...l })) },
    questions: s.questions.map((q) => ({
        ...q,
        options: q.options.map((o) => ({ ...o })),
    })),
});

const readPref = <T extends string>(
    key: string,
    allowed: readonly T[],
    fallback: T,
): T => {
    try {
        const value = localStorage.getItem(key);
        return allowed.includes(value as T) ? (value as T) : fallback;
    } catch {
        return fallback;
    }
};

const writePref = (key: string, value: string) => {
    try {
        localStorage.setItem(key, value);
    } catch {
        /* ignore */
    }
};

// Excel formula injection himoyasi: xodim javobi "=..." bilan boshlanishi mumkin
const csvSafe = (value: unknown): string => {
    const s = String(value ?? '');
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

const maskPassport = (passport?: string) =>
    passport && passport.length > 4
        ? `${passport.slice(0, 2)}•••${passport.slice(-3)}`
        : passport || '';

const formatDate = (date: string, locale: string, fallback: string) => {
    if (!date) return fallback;
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00` : date;
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString(locale);
};

// Muddatgacha necha kun qoldi: bugun = 0, kecha = -1
const daysLeft = (deadline: string): number | null => {
    if (!deadline) return null;
    const end = new Date(`${deadline}T00:00:00`);
    if (Number.isNaN(end.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((end.getTime() - today.getTime()) / 86400000);
};

const progressOf = (s: Survey) =>
    s.target > 0 ? Math.min(100, Math.round((s.responses / s.target) * 100)) : 0;

const audienceLabel = (value: string, t: any) => {
    if (value === 'all_employees') return t.allEmployees;
    if (value === 'managers') return t.managers;
    return t.newEmployees;
};

const questionIcon = (type: QuestionType): LucideIcon => {
    if (type === 'rating') return Star;
    if (type === 'single') return ListChecks;
    if (type === 'multiple') return CheckCircle2;
    return MessageSquare;
};

const statusActions = (s: Survey, t: any, tr: Tr) => {
    const list: { to: Status; icon: LucideIcon; label: string; cls: string }[] = [];

    if (s.status === 'draft') {
        list.push({
            to: 'active',
            icon: Play,
            label: t.activate,
            cls: 'text-emerald-400 hover:bg-emerald-500/10',
        });
    }
    if (s.status === 'active') {
        list.push({
            to: 'completed',
            icon: Pause,
            label: t.pause,
            cls: 'text-amber-400 hover:bg-amber-500/10',
        });
    }
    if (s.status === 'completed') {
        list.push({
            to: 'active',
            icon: Play,
            label: t.restore,
            cls: 'text-emerald-400 hover:bg-emerald-500/10',
        });
    }
    if (s.status === 'archived') {
        list.push({
            to: 'draft',
            icon: ArchiveRestore,
            label: tr('Arxivdan chiqarish', 'Вернуть из архива'),
            cls: 'text-zinc-300 hover:bg-white/5 hover:text-white',
        });
    } else {
        list.push({
            to: 'archived',
            icon: Archive,
            label: tr('Arxivlash', 'В архив'),
            cls: 'text-zinc-400 hover:bg-white/5 hover:text-white',
        });
    }

    return list;
};

// Bitta tilda bo'sh qolgan maydonni ikkinchisidan to'ldiradi
const both = (a: string, b: string): [string, string] => {
    const x = a.trim();
    const y = b.trim();
    return [x || y, y || x];
};

const fillMissing = (form: SurveyForm): SurveyForm => {
    const [title_uz, title_ru] = both(form.title_uz, form.title_ru);
    const [description_uz, description_ru] = both(
        form.description_uz,
        form.description_ru,
    );

    return {
        ...form,
        title_uz,
        title_ru,
        description_uz,
        description_ru,
        questions: form.questions.map((q) => {
            const [qt_uz, qt_ru] = both(q.title_uz, q.title_ru);
            const [qd_uz, qd_ru] = both(q.description_uz, q.description_ru);

            return {
                ...q,
                title_uz: qt_uz,
                title_ru: qt_ru,
                description_uz: qd_uz,
                description_ru: qd_ru,
                options: isChoice(q.type)
                    ? q.options
                          .map((o) => {
                              const [uz, ru] = both(o.uz, o.ru);
                              return { ...o, uz, ru };
                          })
                          .filter((o) => o.uz)
                    : [],
            };
        }),
    };
};

interface ValidationMessages {
    required: string;
    questions: string;
    questionTitle: string;
    options: string;
    dates: string;
}

const validateForm = (
    f: SurveyForm,
    m: ValidationMessages,
): Record<string, string> => {
    const e: Record<string, string> = {};

    if (!f.title_uz) e.title = m.required;
    if (f.questions.length === 0) e.questions = m.questions;

    f.questions.forEach((q) => {
        if (!q.title_uz) e[`q:${q.id}:title`] = m.questionTitle;
        if (isChoice(q.type) && q.options.length < 2) {
            e[`q:${q.id}:options`] = m.options;
        }
    });

    if (f.startDate && f.deadline && f.deadline < f.startDate) e.dates = m.dates;

    return e;
};

const tabOfError = (key: string): FormTab =>
    key === 'title' || key === 'dates' ? 'basic' : 'questions';

// =====================================================
// API MAPPING
// =====================================================

const mapSurveyFromApi = (item: any): Survey => ({
    id: String(item._id ?? item.id),
    title_uz: item.title_uz || '',
    title_ru: item.title_ru || '',
    description_uz: item.description_uz || '',
    description_ru: item.description_ru || '',
    audience: item.audience || 'new_employees',
    status: (item.status || 'draft') as Status,
    questions: [...(item.questions || [])]
        .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
        .map(
            (q: any, index: number): Question => ({
                id: String(q.question_id || q._id || `question-${index + 1}`),
                block: q.block || '',
                type: (q.type || 'text') as QuestionType,
                required: Boolean(q.required),
                title_uz: q.title_uz || '',
                title_ru: q.title_ru || '',
                description_uz: q.description_uz || '',
                description_ru: q.description_ru || '',
                min_rating: Number(q.min_rating ?? 1),
                max_rating: q.type === 'rating' ? 7 : Number(q.max_rating ?? 7),
                options: Array.isArray(q.options)
                    ? q.options.map(
                          (o: any): Option =>
                              typeof o === 'string'
                                  ? { value: o, uz: o, ru: o }
                                  : {
                                        value: String(o.value ?? rid()),
                                        uz: o.label_uz || '',
                                        ru: o.label_ru || '',
                                    },
                      )
                    : [],
            }),
        ),
    createdAt: item.createdAt || '',
    startDate: item.start_date ? String(item.start_date).slice(0, 10) : '',
    deadline: item.deadline ? String(item.deadline).slice(0, 10) : '',
    targetDays:
        Array.isArray(item.target_days) && item.target_days.length
            ? item.target_days.map(Number)
            : [7, 30, 60, 90],
    allowEdit: item.allow_edit !== false,
    version: Number(item.version ?? 1),
    responses: Number(item.statistics?.submitted ?? item.submitted_count ?? 0),
    drafts: Number(item.statistics?.draft ?? 0),
    target: Number(item.eligible_employee_count ?? 0),
    tz: tzFromApi(item),
});

// Holat joriy qiymatida saqlanadi: tahrirlash faol so'rovnomani qoralamaga qaytarmaydi
const mapSurveyToPayload = (
    form: SurveyForm,
    status: Status,
): AdaptationSurveyPayload => ({
    title_uz: form.title_uz.trim(),
    title_ru: form.title_ru.trim(),
    description_uz: form.description_uz.trim(),
    description_ru: form.description_ru.trim(),
    audience: form.audience as AdaptationSurveyPayload['audience'],
    status,
    target_days: form.targetDays.length
        ? [...form.targetDays].sort((a, b) => a - b)
        : [7, 30, 60, 90],
    start_date: form.startDate || null,
    deadline: form.deadline || null,
    allow_edit: form.allowEdit,
    allow_anonymous: false,
    ...tzToPayload(form.tz),
    questions: form.questions.map((q, index) => ({
        question_id: q.id,
        order: index + 1,
        block: q.block || '',
        type: q.type,
        title_uz: q.title_uz.trim(),
        title_ru: q.title_ru.trim(),
        description_uz: q.description_uz.trim(),
        description_ru: q.description_ru.trim(),
        required: q.required,
        ...(q.type === 'rating'
            ? { min_rating: 1, max_rating: 7 }
            : {}),
        options: isChoice(q.type)
            ? q.options.map((o) => ({
                  value: o.value,
                  label_uz: o.uz.trim(),
                  label_ru: o.ru.trim(),
              }))
            : [],
    })),
});

// =====================================================
// SMALL COMPONENTS
// =====================================================

function Tile({
    label,
    value,
    tone,
}: {
    label: string;
    value: string | number;
    tone: string;
}) {
    return (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
            <p className={`text-xl font-black tabular-nums ${tone}`}>{value}</p>
            <p className="mt-1 text-[11px] font-semibold text-zinc-500">{label}</p>
        </div>
    );
}

function ProgressBar({ value }: { value: number }) {
    return (
        <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${value}%` }}
                transition={{ duration: 0.8 }}
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
            />
        </div>
    );
}

function DeadlineBadge({
    survey,
    lang,
    locale,
    noDeadline,
}: {
    survey: Survey;
    lang: Lang;
    locale: string;
    noDeadline: string;
}) {
    const tr = makeTr(lang);

    if (!survey.deadline) {
        return (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500">
                <Clock className="h-3.5 w-3.5" />
                {noDeadline}
            </span>
        );
    }

    const dateText = formatDate(survey.deadline, locale, noDeadline);
    const left = daysLeft(survey.deadline);
    const live = survey.status === 'active' || survey.status === 'draft';

    let tone = 'text-zinc-400';
    let label = dateText;

    if (live && left !== null) {
        if (left < 0) {
            tone = 'text-rose-400';
            label = tr('Muddati o‘tgan', 'Срок истёк');
        } else if (left === 0) {
            tone = 'text-amber-400';
            label = tr('Bugun tugaydi', 'Заканчивается сегодня');
        } else if (left <= 3) {
            tone = 'text-amber-400';
            label = tr(`${left} kun qoldi`, `Осталось ${left} дн.`);
        }
    }

    return (
        <span
            title={dateText}
            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${tone}`}
        >
            <Clock className="h-3.5 w-3.5" />
            {label}
        </span>
    );
}

// ---------- Savol muharriri (modul darajasida: inputlar fokusni yo'qotmasligi uchun) ----------

interface QuestionEditorProps {
    q: Question;
    index: number;
    total: number;
    collapsed: boolean;
    lang: Lang;
    t: any;
    titleError?: string;
    optionsError?: string;
    onPatch: (patch: Partial<Question>) => void;
    onChangeType: (type: QuestionType) => void;
    onMove: (dir: -1 | 1) => void;
    onDuplicate: () => void;
    onRemove: () => void;
    onToggle: () => void;
    onOptionPatch: (optionIndex: number, patch: Partial<Option>) => void;
    onAddOption: () => void;
    onRemoveOption: (optionIndex: number) => void;
}

function QuestionEditor(props: QuestionEditorProps) {
    const {
        q,
        index,
        total,
        collapsed,
        lang,
        t,
        titleError,
        optionsError,
        onPatch,
        onChangeType,
        onMove,
        onDuplicate,
        onRemove,
        onToggle,
        onOptionPatch,
        onAddOption,
        onRemoveOption,
    } = props;

    const tr = makeTr(lang);
    const QIcon = questionIcon(q.type);
    const [showDesc, setShowDesc] = useState(
        Boolean(q.description_uz || q.description_ru),
    );
    const scales = [7];
    const preview = pick(lang, q.title_uz, q.title_ru);

    const iconBtn =
        'rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/5 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-zinc-500';

    return (
        <div
            className={`rounded-2xl border border-l-4 border-white/[0.08] bg-white/[0.025] p-4 ${typeTone[q.type]}`}
        >
            <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-xs font-black text-violet-500">
                    {index + 1}
                </span>
                <QIcon className="h-4 w-4 shrink-0 text-violet-400" />
                <span className="shrink-0 text-xs font-bold text-zinc-400">
                    {q.type === 'rating' ? tr('Baho (1–7)', 'Оценка (1–7)') : t[q.type]}
                </span>

                {collapsed && (
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
                        {preview || '—'}
                        {q.required && <span className="ml-1 text-rose-400">*</span>}
                    </span>
                )}

                <div className="ml-auto flex shrink-0 items-center gap-0.5">
                    <button
                        type="button"
                        onClick={() => onMove(-1)}
                        disabled={index === 0}
                        title={tr('Yuqoriga', 'Вверх')}
                        className={iconBtn}
                    >
                        <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onMove(1)}
                        disabled={index === total - 1}
                        title={tr('Pastga', 'Вниз')}
                        className={iconBtn}
                    >
                        <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={onDuplicate}
                        title={tr('Savolni nusxalash', 'Дублировать вопрос')}
                        className={iconBtn}
                    >
                        <Copy className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={onToggle}
                        title={collapsed ? tr('Yoyish', 'Развернуть') : tr('Yig‘ish', 'Свернуть')}
                        className={iconBtn}
                    >
                        {collapsed ? (
                            <ChevronDown className="h-4 w-4" />
                        ) : (
                            <ChevronUp className="h-4 w-4" />
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={onRemove}
                        title={t.delete}
                        className="rounded-lg p-1.5 text-rose-400 transition hover:bg-rose-500/10"
                    >
                        <Trash2 className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {!collapsed && (
                <div className="mt-4 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={tr('Savol (UZ)', 'Вопрос (UZ)')} error={titleError}>
                            <input
                                value={q.title_uz}
                                onChange={(e) => onPatch({ title_uz: e.target.value })}
                                placeholder={t.questionPlaceholder}
                                className={`input ${titleError ? 'border-rose-500/60' : ''}`}
                            />
                        </Field>
                        <Field label={tr('Savol (RU)', 'Вопрос (RU)')}>
                            <input
                                value={q.title_ru}
                                onChange={(e) => onPatch({ title_ru: e.target.value })}
                                placeholder={t.questionPlaceholder}
                                className="input"
                            />
                        </Field>
                    </div>

                    {showDesc ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label={tr('Izoh (UZ)', 'Пояснение (UZ)')}>
                                <input
                                    value={q.description_uz}
                                    onChange={(e) => onPatch({ description_uz: e.target.value })}
                                    className="input"
                                />
                            </Field>
                            <Field label={tr('Izoh (RU)', 'Пояснение (RU)')}>
                                <input
                                    value={q.description_ru}
                                    onChange={(e) => onPatch({ description_ru: e.target.value })}
                                    className="input"
                                />
                            </Field>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setShowDesc(true)}
                            className="text-xs font-bold text-violet-400 hover:text-violet-500"
                        >
                            + {tr('Izoh qo‘shish', 'Добавить пояснение')}
                        </button>
                    )}

                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field label={t.questionType}>
                            <select
                                value={q.type}
                                onChange={(e) => onChangeType(e.target.value as QuestionType)}
                                className={selectCls}
                            >
                                <option value="text">{t.text}</option>
                                <option value="rating">{tr('Baho (1–7)', 'Оценка (1–7)')}</option>
                                <option value="single">{t.single}</option>
                                <option value="multiple">{t.multiple}</option>
                            </select>
                        </Field>

                        {q.type === 'rating' && (
                            <Field label={tr('Shkala', 'Шкала')}>
                                <select
                                    value={q.max_rating}
                                    onChange={(e) =>
                                        onPatch({ max_rating: Number(e.target.value), min_rating: 1 })
                                    }
                                    className={selectCls}
                                >
                                    {scales.map((n) => (
                                        <option key={n} value={n}>
                                            1 – {n}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        )}

                        <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-white/[0.07] px-3 py-3 text-xs font-semibold text-zinc-400">
                            <input
                                type="checkbox"
                                checked={q.required}
                                onChange={(e) => onPatch({ required: e.target.checked })}
                                className="accent-violet-500"
                            />
                            {t.required}
                        </label>
                    </div>

                    {q.type === 'rating' && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {Array.from({ length: q.max_rating }, (_, i) => i + 1).map((n) => (
                                <div
                                    key={n}
                                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-xs font-bold text-amber-400"
                                >
                                    {n}
                                </div>
                            ))}
                        </div>
                    )}

                    {isChoice(q.type) && (
                        <div className="space-y-2">
                            <p className="text-xs font-bold text-zinc-400">
                                {tr('Javob variantlari', 'Варианты ответа')}
                            </p>

                            {q.options.map((option, optionIndex) => (
                                <div key={option.value} className="flex items-center gap-2">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-xs text-zinc-500">
                                        {optionIndex + 1}
                                    </span>
                                    <input
                                        value={option.uz}
                                        onChange={(e) => onOptionPatch(optionIndex, { uz: e.target.value })}
                                        placeholder={`${t.optionPlaceholder} (UZ)`}
                                        className="input min-w-0 flex-1"
                                    />
                                    <input
                                        value={option.ru}
                                        onChange={(e) => onOptionPatch(optionIndex, { ru: e.target.value })}
                                        placeholder={`${t.optionPlaceholder} (RU)`}
                                        className="input min-w-0 flex-1"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => onRemoveOption(optionIndex)}
                                        disabled={q.options.length <= 2}
                                        className="rounded-lg p-2 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-zinc-500"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            ))}

                            {optionsError && (
                                <p className="text-xs text-rose-400">{optionsError}</p>
                            )}

                            <button
                                type="button"
                                onClick={onAddOption}
                                className="flex items-center gap-2 px-1 py-2 text-xs font-bold text-violet-400 hover:text-violet-500"
                            >
                                <Plus className="h-4 w-4" />
                                {t.addOption}
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ---------- Ro'yxat elementlari ----------

const statusGradient: Record<Status, string> = {
    draft: 'from-amber-400 to-orange-600',
    active: 'from-emerald-400 to-teal-600',
    completed: 'from-sky-400 to-indigo-600',
    archived: 'from-zinc-500 to-zinc-700',
};

const statusGlow: Record<Status, string> = {
    draft: 'bg-amber-500/20',
    active: 'bg-emerald-500/20',
    completed: 'bg-sky-500/20',
    archived: 'bg-zinc-500/10',
};

const statusLabel = (s: Status, t: any) =>
    s === 'draft' ? t.draft : s === 'active' ? t.active : s === 'completed' ? t.completed : t.archived;

// Javob berish foizi uchun aylana
function RateRing({ value, size = 64 }: { value: number; size?: number }) {
    const stroke = 6;
    const r = (size - stroke) / 2;
    const len = 2 * Math.PI * r;
    const color = value >= 70 ? '#34d399' : value >= 35 ? '#fbbf24' : value > 0 ? '#fb7185' : '#52525b';
    return (
        <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="-rotate-90">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(128,128,128,0.2)" strokeWidth={stroke} />
                <motion.circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={color}
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeDasharray={len}
                    initial={{ strokeDashoffset: len }}
                    animate={{ strokeDashoffset: len * (1 - Math.min(100, value) / 100) }}
                    transition={{ duration: 0.9, ease: 'easeOut' }}
                />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-sm font-black tabular-nums text-white">{value}%</span>
            </div>
        </div>
    );
}

function StatusPill({ status, t }: { status: Status; t: any }) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusStyle[status]}`}
        >
            {status === 'active' ? (
                <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
            ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
            )}
            {statusLabel(status, t)}
        </span>
    );
}

interface SurveyItemProps {
    survey: Survey;
    index: number;
    lang: Lang;
    locale: string;
    t: any;
    onPreview: (s: Survey) => void;
    onResponses: (s: Survey) => void;
    onResults: (s: Survey) => void;
    onEdit: (s: Survey) => void;
    onDuplicate: (s: Survey) => void;
    onStatus: (s: Survey, status: Status) => void;
    onDelete: (s: Survey) => void;
}

function SurveyCard(props: SurveyItemProps) {
    const { survey, index, lang, locale, t, onPreview, onResponses, onResults, onEdit, onDuplicate, onStatus, onDelete } = props;
    const tr = makeTr(lang);
    const progress = progressOf(survey);
    const title = pick(lang, survey.title_uz, survey.title_ru);
    const desc = pick(lang, survey.description_uz, survey.description_ru);
    const actions = statusActions(survey, t, tr);
    const days = [...survey.targetDays].sort((a, b) => a - b).join(' · ');

    return (
        <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index, 8) * 0.04 }}
        >
            <SpotlightCard tilt className="group relative h-full overflow-hidden p-5">
                <div
                    className={`pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${statusAccent[survey.status]} to-transparent`}
                />
                <div
                    className={`pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full blur-3xl transition-opacity duration-500 group-hover:opacity-100 ${statusGlow[survey.status]} opacity-60`}
                />

                <div className="relative z-10 flex h-full flex-col">
                    {/* Sarlavha */}
                    <div className="flex items-start justify-between gap-3">
                        <div
                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${statusGradient[survey.status]} shadow-lg shadow-black/30`}
                        >
                            <ClipboardList className="h-6 w-6 text-white" />
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <span className="rounded-full bg-white/[0.06] px-2 py-1 text-[10px] font-black text-zinc-400">
                                v{survey.version}
                            </span>
                            <StatusPill status={survey.status} t={t} />
                        </div>
                    </div>

                    <h3 className="mt-4 line-clamp-2 text-lg font-black leading-snug text-white">{title}</h3>
                    <p className="mt-1.5 line-clamp-2 min-h-10 text-sm leading-5 text-zinc-400">{desc || '—'}</p>

                    {/* Belgilar */}
                    <div className="mt-4 flex flex-wrap gap-1.5">
                        <span className="rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-400">
                            <FileText className="mr-1 inline h-3.5 w-3.5" />
                            {survey.questions.length} {String(t.questions).toLowerCase()}
                        </span>
                        <span className="rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-400">
                            <Users className="mr-1 inline h-3.5 w-3.5" />
                            {audienceLabel(survey.audience, t)}
                        </span>
                        {survey.audience === 'new_employees' && days && (
                            <span className="rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-400">
                                <CalendarDays className="mr-1 inline h-3.5 w-3.5" />
                                {days} {tr('kun', 'дн.')}
                            </span>
                        )}
                        {survey.tz.inviteEnabled && (
                            <span className="rounded-lg bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-bold text-sky-500">
                                <Send className="mr-1 inline h-3.5 w-3.5" />
                                {tr('Avto-taklif', 'Авто-приглашение')}
                            </span>
                        )}
                        {survey.tz.repeatAllowed && (
                            <span className="rounded-lg bg-violet-500/10 px-2.5 py-1.5 text-[11px] font-bold text-violet-500">
                                <Repeat className="mr-1 inline h-3.5 w-3.5" />
                                {tr(`Har ${survey.tz.repeatAfterDays} kun`, `Каждые ${survey.tz.repeatAfterDays} дн.`)}
                            </span>
                        )}
                    </div>

                    {/* Javoblar */}
                    <button
                        onClick={() => onResults(survey)}
                        className="mt-4 flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3 text-left transition hover:border-white/[0.12] hover:bg-white/[0.05]"
                    >
                        <RateRing value={progress} />
                        <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-semibold text-zinc-500">{t.responseRate}</p>
                            <p className="text-xl font-black tabular-nums text-white">
                                {survey.responses}
                                {survey.target > 0 && (
                                    <span className="text-sm font-bold text-zinc-500"> / {survey.target}</span>
                                )}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                <DeadlineBadge survey={survey} lang={lang} locale={locale} noDeadline={t.noDeadline} />
                                {survey.drafts > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400/90">
                                        <Timer className="h-3.5 w-3.5" />
                                        {tr(`${survey.drafts} jarayonda`, `${survey.drafts} в процессе`)}
                                    </span>
                                )}
                            </div>
                        </div>
                        <ChevronRight className="h-5 w-5 shrink-0 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-white" />
                    </button>

                    {/* Amallar */}
                    <div className="mt-auto flex items-center gap-1 border-t border-white/[0.06] pt-4">
                        <button
                            onClick={() => onResults(survey)}
                            className="btn btn-primary !px-3 !py-2 text-xs"
                        >
                            <BarChart3 className="h-4 w-4" />
                            {tr('Natijalar', 'Результаты')}
                        </button>

                        <button
                            onClick={() => onResponses(survey)}
                            title={tr('Javoblar', 'Ответы')}
                            className="rounded-lg p-2 text-emerald-400 transition hover:bg-emerald-500/10"
                        >
                            <MessageSquare className="h-4 w-4" />
                        </button>

                        <button
                            onClick={() => onPreview(survey)}
                            title={t.preview}
                            className="rounded-lg p-2 text-zinc-400 transition hover:bg-white/5 hover:text-white"
                        >
                            <Eye className="h-4 w-4" />
                        </button>

                        <button
                            onClick={() => onEdit(survey)}
                            title={t.edit}
                            className="rounded-lg p-2 text-sky-400 transition hover:bg-sky-500/10"
                        >
                            <Pencil className="h-4 w-4" />
                        </button>

                        <button
                            onClick={() => onDuplicate(survey)}
                            title={t.duplicate}
                            className="rounded-lg p-2 text-violet-400 transition hover:bg-violet-500/10"
                        >
                            <Copy className="h-4 w-4" />
                        </button>

                        {actions.map((a) => {
                            const Icon = a.icon;
                            return (
                                <button
                                    key={a.to}
                                    onClick={() => onStatus(survey, a.to)}
                                    title={a.label}
                                    className={`rounded-lg p-2 transition ${a.cls}`}
                                >
                                    <Icon className="h-4 w-4" />
                                </button>
                            );
                        })}

                        <button
                            onClick={() => onDelete(survey)}
                            title={t.delete}
                            className={`ml-auto rounded-lg p-2 transition hover:bg-rose-500/10 ${
                                survey.responses > 0 && survey.status !== 'archived' ? 'text-rose-400/40' : 'text-rose-400'
                            }`}
                        >
                            <Trash2 className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            </SpotlightCard>
        </motion.div>
    );
}

function SurveyRow(props: SurveyItemProps) {
    const { survey, lang, locale, t, onPreview, onResponses, onResults, onEdit, onDuplicate, onStatus, onDelete } = props;
    const tr = makeTr(lang);
    const progress = progressOf(survey);
    const title = pick(lang, survey.title_uz, survey.title_ru);
    const desc = pick(lang, survey.description_uz, survey.description_ru);
    const actions = statusActions(survey, t, tr);

    return (
        <tr className="group border-b border-white/[0.05] last:border-0 hover:bg-white/[0.03]">
            <td className="p-4">
                <div className="flex items-center gap-3">
                    <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${statusGradient[survey.status]}`}
                    >
                        <ClipboardList className="h-5 w-5 text-white" />
                    </div>
                    <div className="min-w-0 max-w-xs">
                        <button
                            onClick={() => onResults(survey)}
                            className="block max-w-full truncate text-left font-bold text-white hover:underline"
                        >
                            {title}
                        </button>
                        <p className="mt-0.5 truncate text-xs text-zinc-500">
                            v{survey.version} · {audienceLabel(survey.audience, t)} · {desc || '—'}
                        </p>
                    </div>
                </div>
            </td>

            <td className="p-4">
                <StatusPill status={survey.status} t={t} />
            </td>

            <td className="p-4">
                <span className="rounded-lg bg-white/[0.05] px-2 py-1 text-xs font-bold text-zinc-300">
                    {survey.questions.length}
                </span>
            </td>

            <td className="p-4">
                <div className="flex items-center gap-3">
                    <RateRing value={progress} size={44} />
                    <div>
                        <p className="text-sm font-black tabular-nums text-white">
                            {survey.responses}
                            {survey.target > 0 && <span className="text-zinc-500"> / {survey.target}</span>}
                        </p>
                        {survey.drafts > 0 && (
                            <p className="text-[11px] text-amber-400/90">
                                {tr(`${survey.drafts} jarayonda`, `${survey.drafts} в процессе`)}
                            </p>
                        )}
                    </div>
                </div>
            </td>

            <td className="p-4">
                <DeadlineBadge survey={survey} lang={lang} locale={locale} noDeadline={t.noDeadline} />
            </td>

            <td className="p-4">
                <div className="flex justify-end gap-1">
                    <button
                        onClick={() => onResults(survey)}
                        title={tr('Natijalar', 'Результаты')}
                        className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/10"
                    >
                        <BarChart3 className="h-4 w-4" />
                    </button>
                    <button
                        onClick={() => onResponses(survey)}
                        title={tr('Javoblar', 'Ответы')}
                        className="rounded-lg p-2 text-emerald-400 hover:bg-emerald-500/10"
                    >
                        <MessageSquare className="h-4 w-4" />
                    </button>
                    <button
                        onClick={() => onPreview(survey)}
                        title={t.preview}
                        className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white"
                    >
                        <Eye className="h-4 w-4" />
                    </button>
                    <button
                        onClick={() => onEdit(survey)}
                        title={t.edit}
                        className="rounded-lg p-2 text-sky-400 hover:bg-sky-500/10"
                    >
                        <Pencil className="h-4 w-4" />
                    </button>
                    <button
                        onClick={() => onDuplicate(survey)}
                        title={t.duplicate}
                        className="rounded-lg p-2 text-violet-400 hover:bg-violet-500/10"
                    >
                        <Copy className="h-4 w-4" />
                    </button>
                    {actions.map((a) => {
                        const Icon = a.icon;
                        return (
                            <button
                                key={a.to}
                                onClick={() => onStatus(survey, a.to)}
                                title={a.label}
                                className={`rounded-lg p-2 ${a.cls}`}
                            >
                                <Icon className="h-4 w-4" />
                            </button>
                        );
                    })}
                    <button
                        onClick={() => onDelete(survey)}
                        title={t.delete}
                        className={`rounded-lg p-2 hover:bg-rose-500/10 ${
                            survey.responses > 0 && survey.status !== 'archived' ? 'text-rose-400/40' : 'text-rose-400'
                        }`}
                    >
                        <Trash2 className="h-4 w-4" />
                    </button>
                </div>
            </td>
        </tr>
    );
}

// =====================================================
// PAGE
// =====================================================

export default function AdaptationSurveyPage() {
    const { t: i18n, lang: appLang } = useT();
    const lang: Lang = appLang === 'ru' ? 'ru' : 'uz';
    const locale = lang === 'ru' ? 'ru-RU' : 'uz-UZ';

    // Interfeys tarjimalari mavjud i18n tizimidan, yangi matnlar tr() orqali
    const t = i18n.adaptationSurvey;
    const toast = useToast();
    const navigate = useNavigate();
    const tr = useMemo(() => makeTr(lang), [lang]);

    // loadSurveys identifikatori o'zgarmasligi uchun
    const toastRef = useRef(toast);
    toastRef.current = toast;
    const loadErrorRef = useRef<string>(t.loadError);
    loadErrorRef.current = t.loadError;

    // ---------- ma'lumot ----------
    const [surveys, setSurveys] = useState<Survey[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // ---------- ro'yxat boshqaruvi ----------
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<FilterStatus>('all');
    const [view, setView] = useState<View>(() =>
        readPref('survey_view', ['grid', 'list'] as const, 'grid'),
    );
    const [sort, setSort] = useState<SortKey>(() =>
        readPref('survey_sort', SORT_KEYS, 'newest'),
    );

    // ---------- forma ----------
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<Survey | null>(null);
    const [form, setForm] = useState<SurveyForm>(emptyForm());
    const [formTab, setFormTab] = useState<FormTab>('basic');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [triedSubmit, setTriedSubmit] = useState(false);
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const [saving, setSaving] = useState(false);
    const initialJson = useRef('');

    // ---------- ko'rish oynasi ----------
    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewSurvey, setPreviewSurvey] = useState<Survey | null>(null);
    const [previewLang, setPreviewLang] = useState<Lang>('uz');
    const [previewAnswers, setPreviewAnswers] = useState<
        Record<string, number | string | string[]>
    >({});

    // ---------- natijalar oynasi ----------
    const [responsesOpen, setResponsesOpen] = useState(false);
    const [responsesSurvey, setResponsesSurvey] = useState<Survey | null>(null);
    const [responsesTab, setResponsesTab] = useState<ResponsesTab>('stats');
    const [responses, setResponses] = useState<any[]>([]);
    const [responsesLoading, setResponsesLoading] = useState(false);
    const [responsesPage, setResponsesPage] = useState(1);
    const [responsesPages, setResponsesPages] = useState(1);
    const [responsesTotal, setResponsesTotal] = useState(0);
    const [stats, setStats] = useState<any | null>(null);
    const [statsLoading, setStatsLoading] = useState(false);
    const [exporting, setExporting] = useState(false);
    const reqId = useRef(0);

    // ---------- tasdiqlash ----------
    const [confirm, setConfirm] = useState<ConfirmState>(null);
    const [busy, setBusy] = useState(false);

    const searchRef = useRef<HTMLInputElement>(null);

    const anyModalOpen =
        modalOpen || previewOpen || responsesOpen || Boolean(confirm);
    const anyModalOpenRef = useRef(anyModalOpen);
    anyModalOpenRef.current = anyModalOpen;

    // =====================================================
    // LOAD
    // =====================================================

    const loadSurveys = useCallback(async (opts?: { silent?: boolean }) => {
        if (opts?.silent) setRefreshing(true);
        else setLoaded(false);

        try {
            const response = await getAdaptationSurveys();

            const list = Array.isArray(response?.data)
                ? response.data
                : Array.isArray(response?.data?.data)
                  ? response.data.data
                  : Array.isArray(response)
                    ? response
                    : [];

            setSurveys(list.map((item: any) => mapSurveyFromApi(item)));
        } catch (error: any) {
            console.error('Adaptation surveys load error:', error);
            if (!opts?.silent) {
                toastRef.current.error(
                    error?.response?.data?.message || loadErrorRef.current,
                );
            }
        } finally {
            setLoaded(true);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void loadSurveys();
    }, [loadSurveys]);

    // Har 60 soniyada jim yangilash (oyna ochiq bo'lmasa)
    useEffect(() => {
        const id = window.setInterval(() => {
            if (document.visibilityState === 'visible' && !anyModalOpenRef.current) {
                void loadSurveys({ silent: true });
            }
        }, 60_000);
        return () => window.clearInterval(id);
    }, [loadSurveys]);

    useEffect(() => writePref('survey_view', view), [view]);
    useEffect(() => writePref('survey_sort', sort), [sort]);

    // =====================================================
    // STATISTICS
    // =====================================================

    const stat = useMemo(() => {
        const active = surveys.filter((s) => s.status === 'active');
        const totalResponses = surveys.reduce((sum, s) => sum + s.responses, 0);
        const drafts = surveys.reduce((sum, s) => sum + s.drafts, 0);
        const target = surveys.reduce((sum, s) => sum + s.target, 0);

        // Eng ko'p javob olgan faol so'rovnoma
        const top =
            [...active].sort((a, b) => b.responses - a.responses).find((s) => s.responses > 0) || null;
        const rate = target > 0 ? Math.round((totalResponses / target) * 100) : 0;

        const attention = active.filter((s) => {
            if (s.questions.length === 0) return true;
            const left = daysLeft(s.deadline);
            return left !== null && left < 0;
        });

        const counts: Record<FilterStatus, number> = {
            all: surveys.length,
            active: active.length,
            draft: surveys.filter((s) => s.status === 'draft').length,
            completed: surveys.filter((s) => s.status === 'completed').length,
            archived: surveys.filter((s) => s.status === 'archived').length,
        };

        return {
            total: surveys.length,
            active: active.length,
            responses: totalResponses,
            drafts,
            target,
            top,
            rate: Math.min(rate, 100),
            attention,
            counts,
        };
    }, [surveys]);

    // =====================================================
    // FILTER + SORT
    // =====================================================

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();

        const list = surveys
            .filter((s) => filter === 'all' || s.status === filter)
            .filter(
                (s) =>
                    !q ||
                    `${s.title_uz} ${s.title_ru} ${s.description_uz} ${s.description_ru}`
                        .toLowerCase()
                        .includes(q),
            );

        const sorted = [...list];
        switch (sort) {
            case 'deadline':
                sorted.sort((a, b) =>
                    (a.deadline || '9999-99-99').localeCompare(b.deadline || '9999-99-99'),
                );
                break;
            case 'responses':
                sorted.sort((a, b) => b.responses - a.responses);
                break;
            case 'name':
                sorted.sort((a, b) =>
                    pick(lang, a.title_uz, a.title_ru).localeCompare(
                        pick(lang, b.title_uz, b.title_ru),
                        locale,
                    ),
                );
                break;
            default:
                sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        }
        return sorted;
    }, [surveys, query, filter, sort, lang, locale]);

    // =====================================================
    // FORM: OPEN / CLOSE
    // =====================================================

    const openForm = useCallback((survey: Survey | null) => {
        const next = survey ? formFromSurvey(survey) : emptyForm();
        setEditing(survey);
        setForm(next);
        initialJson.current = JSON.stringify(next);
        setErrors({});
        setTriedSubmit(false);
        setFormTab('basic');
        setCollapsed(new Set());
        setModalOpen(true);
    }, []);

    const openCreate = useCallback(() => openForm(null), [openForm]);

    const closeForm = () => {
        setModalOpen(false);
        setEditing(null);
    };

    const requestCloseForm = () => {
        if (saving) return;
        if (JSON.stringify(form) !== initialJson.current) {
            setConfirm({ kind: 'discard' });
        } else {
            closeForm();
        }
    };

    useHotkey('n', openCreate, !anyModalOpen);
    useHotkey('/', () => searchRef.current?.focus(), !anyModalOpen);

    // =====================================================
    // FORM: VALIDATION
    // =====================================================

    const validationMessages = useMemo<ValidationMessages>(
        () => ({
            required: t.requiredError,
            questions: t.questionError,
            questionTitle: t.questionPlaceholder,
            options: t.noOptions,
            dates: tr(
                'Tugash sanasi boshlanish sanasidan oldin bo‘lishi mumkin emas',
                'Дата окончания не может быть раньше даты начала',
            ),
        }),
        [t.requiredError, t.questionError, t.questionPlaceholder, t.noOptions, tr],
    );

    // Birinchi urinishdan keyin xatolar jonli yangilanadi
    useEffect(() => {
        if (!modalOpen || !triedSubmit) return;
        setErrors(validateForm(fillMissing(form), validationMessages));
    }, [form, modalOpen, triedSubmit, validationMessages]);

    const errorTabs = useMemo(
        () => new Set(Object.keys(errors).map(tabOfError)),
        [errors],
    );

    // =====================================================
    // FORM: QUESTIONS
    // =====================================================

    const patchForm = (patch: Partial<SurveyForm>) =>
        setForm((current) => ({ ...current, ...patch }));

    const patchTz = (patch: Partial<TzSettings>) =>
        setForm((current) => ({ ...current, tz: { ...current.tz, ...patch } }));

    // TZ: 35 ta fikrli tayyor so'rovnoma (qoralama) yaratish
    const createFromTz = async () => {
        try {
            await createOrgSocializationTemplate();
            toast.success(
                tr('35 ta fikrli shablon yaratildi (qoralama)', 'Шаблон из 35 утверждений создан (черновик)'),
            );
            await loadSurveys({ silent: true });
        } catch (error: any) {
            toast.error(error?.response?.data?.error || error?.response?.data?.message || t.saveError);
        }
    };

    // TZ: Excel eksport (35 javob + 3 blok o'rtachasi)
    const exportExcel = async (survey: Survey) => {
        try {
            await downloadAdaptationExcel(survey.id);
        } catch {
            toast.error(tr('Excel yuklab bo‘lmadi', 'Не удалось скачать Excel'));
        }
    };

    const patchQuestion = (id: string, patch: Partial<Question>) =>
        setForm((current) => ({
            ...current,
            questions: current.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
        }));

    const addQuestion = (type: QuestionType) =>
        setForm((current) => ({
            ...current,
            questions: [...current.questions, blankQuestion(type)],
        }));

    const removeQuestion = (id: string) =>
        setForm((current) => ({
            ...current,
            questions: current.questions.filter((q) => q.id !== id),
        }));

    const moveQuestion = (index: number, dir: -1 | 1) =>
        setForm((current) => {
            const target = index + dir;
            if (target < 0 || target >= current.questions.length) return current;
            const questions = [...current.questions];
            [questions[index], questions[target]] = [questions[target], questions[index]];
            return { ...current, questions };
        });

    const duplicateQuestion = (index: number) =>
        setForm((current) => {
            const source = current.questions[index];
            if (!source) return current;
            const copy: Question = {
                ...source,
                id: uid(),
                options: source.options.map((o) => ({ ...o, value: newOption().value })),
            };
            const questions = [...current.questions];
            questions.splice(index + 1, 0, copy);
            return { ...current, questions };
        });

    const changeQuestionType = (id: string, type: QuestionType) =>
        setForm((current) => ({
            ...current,
            questions: current.questions.map((q) => {
                if (q.id !== id) return q;
                let options = q.options;
                if (isChoice(type) && !isChoice(q.type)) options = [newOption(), newOption()];
                if (!isChoice(type)) options = [];
                return { ...q, type, options };
            }),
        }));

    const patchOption = (questionId: string, optionIndex: number, patch: Partial<Option>) =>
        setForm((current) => ({
            ...current,
            questions: current.questions.map((q) =>
                q.id === questionId
                    ? {
                          ...q,
                          options: q.options.map((o, i) => (i === optionIndex ? { ...o, ...patch } : o)),
                      }
                    : q,
            ),
        }));

    const addOption = (questionId: string) =>
        setForm((current) => ({
            ...current,
            questions: current.questions.map((q) =>
                q.id === questionId ? { ...q, options: [...q.options, newOption()] } : q,
            ),
        }));

    const removeOption = (questionId: string, optionIndex: number) =>
        setForm((current) => ({
            ...current,
            questions: current.questions.map((q) =>
                q.id === questionId && q.options.length > 2
                    ? { ...q, options: q.options.filter((_, i) => i !== optionIndex) }
                    : q,
            ),
        }));

    const toggleCollapsed = (id: string) =>
        setCollapsed((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const toggleTargetDay = (day: number) =>
        setForm((current) => {
            const has = current.targetDays.includes(day);
            if (has && current.targetDays.length === 1) return current;
            return {
                ...current,
                targetDays: has
                    ? current.targetDays.filter((d) => d !== day)
                    : [...current.targetDays, day].sort((a, b) => a - b),
            };
        });

    const applyTemplate = (tpl: Template) => {
        setForm((current) => ({
            ...current,
            title_uz: tpl.title_uz,
            title_ru: tpl.title_ru,
            description_uz: tpl.description_uz,
            description_ru: tpl.description_ru,
            audience: 'new_employees',
            targetDays: [...tpl.targetDays],
            questions: tpl.questions.map((tq) => ({
                ...blankQuestion(tq.type),
                required: tq.required,
                title_uz: tq.uz,
                title_ru: tq.ru,
                max_rating: tq.max ?? 7,
                options: (tq.options || []).map(([uz, ru]) => newOption(uz, ru)),
            })),
        }));
        setCollapsed(new Set());
        setFormTab('questions');
    };

    // =====================================================
    // FORM: SUBMIT
    // =====================================================

    const submit = async (event?: FormEvent) => {
        event?.preventDefault();
        if (saving) return;

        const filled = fillMissing(form);
        const nextErrors = validateForm(filled, validationMessages);
        setTriedSubmit(true);
        setErrors(nextErrors);

        const keys = Object.keys(nextErrors);
        if (keys.length > 0) {
            setFormTab(tabOfError(keys[0]));
            toast.error(
                tr('Formadagi xatolarni tuzating', 'Исправьте ошибки в форме'),
            );
            return;
        }

        setSaving(true);

        try {
            const payload = mapSurveyToPayload(filled, editing?.status ?? 'draft');

            if (editing) {
                await updateAdaptationSurvey(editing.id, payload);
                toast.success(t.updated);
            } else {
                await createAdaptationSurvey(payload);
                toast.success(t.created);
            }

            closeForm();
            await loadSurveys({ silent: true });
        } catch (error: any) {
            console.error('Adaptation survey save error:', error);
            toast.error(error?.response?.data?.message || t.saveError);
        } finally {
            setSaving(false);
        }
    };

    // Enter bosilganda forma tasodifan saqlanib ketmasin
    const handleFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
        if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') {
            event.preventDefault();
        }
    };

    // =====================================================
    // STATUS / DELETE / DUPLICATE
    // =====================================================

    const applyStatus = async (survey: Survey, status: Status) => {
        await updateAdaptationSurveyStatus(survey.id, status);
        setSurveys((previous) =>
            previous.map((item) => (item.id === survey.id ? { ...item, status } : item)),
        );
        toast.success(t.statusUpdated);
    };

    const requestStatus = (survey: Survey, status: Status) => {
        if (status === 'active') {
            if (survey.questions.length === 0) {
                toast.error(
                    tr(
                        'Savollar yo‘q: avval savol qo‘shing',
                        'Нет вопросов: сначала добавьте вопросы',
                    ),
                );
                return;
            }
            const left = daysLeft(survey.deadline);
            if (left !== null && left < 0) {
                toast.error(
                    tr(
                        'Muddati o‘tgan: avval muddatni yangilang',
                        'Срок истёк: сначала обновите срок',
                    ),
                );
                return;
            }
            setConfirm({ kind: 'status', survey, status });
            return;
        }

        if (status === 'archived') {
            setConfirm({ kind: 'status', survey, status });
            return;
        }

        applyStatus(survey, status).catch((error: any) => {
            console.error('Survey status update error:', error);
            toast.error(error?.response?.data?.message || t.saveError);
        });
    };

    // Javoblari bor so'rovnoma avval arxivlanadi, arxivdagisi esa javoblari bilan o'chiriladi
    const requestDelete = (survey: Survey) => {
        if (survey.responses > 0 && survey.status !== 'archived') {
            toast.info(
                tr(
                    'Javoblari bor so‘rovnomani o‘chirish uchun avval uni arxivlang.',
                    'Чтобы удалить опрос с ответами, сначала отправьте его в архив.',
                ),
            );
            return;
        }
        setConfirm({ kind: 'delete', survey });
    };

    const duplicateSurvey = async (survey: Survey) => {
        try {
            await duplicateAdaptationSurvey(survey.id);
            toast.success(t.duplicated);
            await loadSurveys({ silent: true });
        } catch (error: any) {
            console.error('Survey duplicate error:', error);
            toast.error(error?.response?.data?.message || t.saveError);
        }
    };

    const confirmCopy = (): { title: string; message: string } => {
        if (!confirm) return { title: '', message: '' };

        if (confirm.kind === 'discard') {
            return {
                title: tr('O‘zgarishlar saqlanmagan', 'Изменения не сохранены'),
                message: tr(
                    'Yopsangiz, kiritilgan o‘zgarishlar yo‘qoladi.',
                    'Если закрыть окно, внесённые изменения будут потеряны.',
                ),
            };
        }

        const name = pick(lang, confirm.survey.title_uz, confirm.survey.title_ru);

        if (confirm.kind === 'delete') {
            const n = confirm.survey.responses + confirm.survey.drafts;
            return {
                title: t.deleteTitle,
                message:
                    n > 0
                        ? tr(
                              `“${name}” va unga berilgan ${n} ta javob butunlay o‘chiriladi. Bu amalni qaytarib bo‘lmaydi. Kerak bo‘lsa, avval natijalarni Excel’ga yuklab oling.`,
                              `Опрос «${name}» и ${n} ответов к нему будут удалены безвозвратно. При необходимости сначала скачайте результаты в Excel.`,
                          )
                        : `${name}. ${t.deleteText}`,
            };
        }

        if (confirm.status === 'active') {
            const count = confirm.survey.target;
            return {
                title: tr('So‘rovnomani faollashtirish', 'Активировать опрос'),
                message: tr(
                    `“${name}” faollashtiriladi va ${String(audienceLabel(confirm.survey.audience, t)).toLowerCase()} xodimlarga ko‘rinadi${count > 0 ? ` (taxminan ${count} xodim)` : ''}.`,
                    `Опрос «${name}» будет активирован и станет виден: ${String(audienceLabel(confirm.survey.audience, t)).toLowerCase()}${count > 0 ? ` (около ${count} сотрудников)` : ''}.`,
                ),
            };
        }

        return {
            title: tr('So‘rovnomani arxivlash', 'Отправить опрос в архив'),
            message: tr(
                `“${name}” xodimlarga ko‘rinmaydi. Javoblar saqlanib qoladi, uni keyin arxivdan chiqarish mumkin.`,
                `Опрос «${name}» перестанет быть виден сотрудникам. Ответы сохранятся, позже его можно вернуть из архива.`,
            ),
        };
    };

    const runConfirm = async () => {
        if (!confirm) return;

        if (confirm.kind === 'discard') {
            setConfirm(null);
            closeForm();
            return;
        }

        setBusy(true);
        try {
            if (confirm.kind === 'delete') {
                await deleteAdaptationSurvey(confirm.survey.id);
                setSurveys((previous) => previous.filter((s) => s.id !== confirm.survey.id));
                toast.success(t.deleted);
            } else {
                await applyStatus(confirm.survey, confirm.status);
            }
            setConfirm(null);
        } catch (error: any) {
            console.error('Survey action error:', error);
            if (error?.response?.status === 409) {
                toast.error(
                    tr(
                        'Javoblari bor so‘rovnomani o‘chirish uchun avval uni arxivlang.',
                        'Чтобы удалить опрос с ответами, сначала отправьте его в архив.',
                    ),
                );
            } else {
                toast.error(error?.response?.data?.message || t.deleteError);
            }
        } finally {
            setBusy(false);
        }
    };

    // =====================================================
    // PREVIEW
    // =====================================================

    const openPreview = (survey: Survey) => {
        setPreviewSurvey(survey);
        setPreviewLang(lang);
        setPreviewAnswers({});
        setPreviewOpen(true);
    };

    const setPreviewAnswer = (id: string, value: number | string | string[]) =>
        setPreviewAnswers((current) => ({ ...current, [id]: value }));

    // =====================================================
    // RESPONSES + STATISTICS
    // =====================================================

    const loadResponsesPage = async (survey: Survey, page: number) => {
        const mine = ++reqId.current;
        setResponsesLoading(true);
        setResponsesPage(page);

        try {
            const payload = await getAdaptationSurveyResponses(survey.id, page, 20);
            if (mine !== reqId.current) return;

            setResponses(Array.isArray(payload?.data) ? payload.data : []);
            setResponsesPages(Number(payload?.pagination?.pages || 1));
            setResponsesTotal(Number(payload?.pagination?.total || 0));
        } catch (error: any) {
            if (mine !== reqId.current) return;
            console.error('Adaptation responses load error:', error);
            toast.error(
                error?.response?.data?.message ||
                    tr('Javoblarni yuklashda xatolik', 'Ошибка загрузки ответов'),
            );
            setResponses([]);
        } finally {
            if (mine === reqId.current) setResponsesLoading(false);
        }
    };

    const loadStats = async (survey: Survey) => {
        setStatsLoading(true);
        setStats(null);
        try {
            const payload = await getAdaptationSurveyStatistics(survey.id);
            setStats(payload?.data ?? null);
        } catch (error) {
            console.error('Adaptation statistics load error:', error);
        } finally {
            setStatsLoading(false);
        }
    };

    const openResponses = (survey: Survey) => {
        setResponsesSurvey(survey);
        setResponsesTab('stats');
        setResponses([]);
        setResponsesTotal(0);
        setResponsesPages(1);
        setResponsesOpen(true);
        void loadStats(survey);
        void loadResponsesPage(survey, 1);
    };

    // Tanlov savollarida qiymat emas, variant matni ko'rsatiladi
    const answerText = (q: Question | undefined, a: any, forLang: Lang): string => {
        if (typeof a?.rating === 'number') {
            return q ? `${a.rating} / ${q.max_rating}` : String(a.rating);
        }
        if (Array.isArray(a?.selected_options) && a.selected_options.length > 0) {
            return a.selected_options
                .map((value: string) => {
                    const option = q?.options.find((o) => o.value === value);
                    return option ? pick(forLang, option.uz, option.ru) : value;
                })
                .join(', ');
        }
        if (typeof a?.text === 'string' && a.text.trim()) return a.text;
        return '—';
    };

    const exportResponses = async (survey: Survey) => {
        if (exporting) return;
        setExporting(true);

        try {
            const all: any[] = [];
            let page = 1;
            let pages = 1;

            do {
                const payload = await getAdaptationSurveyResponses(survey.id, page, 100);
                all.push(...(Array.isArray(payload?.data) ? payload.data : []));
                pages = Number(payload?.pagination?.pages || 1);
                page += 1;
            } while (page <= pages && page <= 50);

            if (all.length === 0) {
                toast.info(tr('Eksport uchun javoblar yo‘q', 'Нет ответов для экспорта'));
                return;
            }

            const rows = all.map((r) => {
                const employee = r.employee || {};
                const department = employee.department || {};
                const position = employee.position || {};
                const answers: any[] = Array.isArray(r.answers) ? r.answers : [];

                const numericRating = (questionIndex: number): number | null => {
                    const q = survey.questions[questionIndex];
                    if (!q) return null;
                    const a = answers.find((item) => String(item.question_id) === q.id);
                    return typeof a?.rating === 'number' && Number.isFinite(a.rating) ? a.rating : null;
                };
                const average = (from: number, to: number): number | string => {
                    const values = Array.from({ length: to - from }, (_, offset) => numericRating(from + offset))
                        .filter((value): value is number => value !== null);
                    return values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : '';
                };
                const hireDate = employee.hire_date || employee.hireDate || employee.employment_date || '';
                const completedAt = r.submitted_at || r.completed_at || '';
                const tenureDays = hireDate && completedAt
                    ? Math.max(0, Math.floor((new Date(completedAt).getTime() - new Date(hireDate).getTime()) / 86400000))
                    : '';
                const row: Record<string, string | number> = {
                    [tr('Xodim', 'Сотрудник')]: csvSafe(employee.full_name || ''),
                    [tr('Ishga kirgan sana', 'Дата приема')]: hireDate ? String(hireDate).slice(0, 10) : '',
                    [tr('Staj (kun)', 'Стаж (дней)')]: tenureDays,
                    [tr('Tashkilotni tushunish (1–12)', 'Понимание организации (1–12)')]: average(0, 12),
                    [tr('Jamoa bilan hamkorlik (13–24)', 'Взаимодействие с командой (13–24)')]: average(12, 24),
                    [tr('Ishni tushunish (25–35)', 'Понимание работы (25–35)')]: average(24, 35),
                    [tr('Bo‘lim', 'Отдел')]: csvSafe(
                        pick(lang, department.name_uz || '', department.name_ru || ''),
                    ),
                    [tr('Lavozim', 'Должность')]: csvSafe(
                        pick(lang, position.name_uz || '', position.name_ru || ''),
                    ),
                    [tr('Holat', 'Статус')]:
                        r.status === 'submitted'
                            ? tr('Topshirilgan', 'Отправлено')
                            : tr('Qoralama', 'Черновик'),
                    [tr('Yakunlangan sana', 'Дата завершения')]: completedAt
                        ? new Date(completedAt).toLocaleString(locale)
                        : '',
                };

                survey.questions.forEach((q, i) => {
                    const answer = answers.find((a) => String(a.question_id) === q.id);
                    row[`${i + 1}. ${pick(lang, q.title_uz, q.title_ru)}`] = csvSafe(
                        answer ? answerText(q, answer, lang) : '',
                    );
                });

                return row;
            });

            const ok = downloadCSV(
                `survey-responses-${new Date().toISOString().slice(0, 10)}.csv`,
                rows,
            );
            if (ok) toast.success(t.exportSuccess);
            else toast.info(t.noResults);
        } catch (error: any) {
            console.error('Responses export error:', error);
            toast.error(
                error?.response?.data?.message ||
                    tr('Eksportda xatolik', 'Ошибка экспорта'),
            );
        } finally {
            setExporting(false);
        }
    };

    // =====================================================
    // EXPORT: SURVEYS LIST
    // =====================================================

    const exportCSV = () => {
        const ok = downloadCSV(
            `adaptation-surveys-${new Date().toISOString().slice(0, 10)}.csv`,
            filtered.map((s) => ({
                ID: s.id,
                Title_UZ: csvSafe(s.title_uz),
                Title_RU: csvSafe(s.title_ru),
                Status: s.status,
                Audience: s.audience,
                Questions: s.questions.length,
                Submitted: s.responses,
                Drafts: s.drafts,
                Eligible: s.target,
                'Rate %': progressOf(s),
                Start: s.startDate,
                Deadline: s.deadline,
                Created: s.createdAt,
            })),
        );

        if (ok) toast.success(t.exportSuccess);
        else toast.info(t.noResults);
    };

    // =====================================================
    // LOADING
    // =====================================================

    if (!loaded) {
        return (
            <div className="space-y-5">
                <div className="h-24 animate-pulse rounded-2xl bg-white/[0.04]" />
                <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                    {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="h-24 animate-pulse rounded-2xl bg-white/[0.04]" />
                    ))}
                </div>
                <div className="h-16 animate-pulse rounded-2xl bg-white/[0.04]" />
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {[1, 2, 3].map((n) => (
                        <div key={n} className="h-72 animate-pulse rounded-2xl bg-white/[0.04]" />
                    ))}
                </div>
            </div>
        );
    }

    // =====================================================
    // DERIVED UI DATA
    // =====================================================

    const filterChips: { id: FilterStatus; label: string }[] = [
        { id: 'all', label: t.allStatus },
        { id: 'active', label: t.active },
        { id: 'draft', label: t.draft },
        { id: 'completed', label: t.completed },
        { id: 'archived', label: t.archived },
    ];

    const sortLabels: Record<SortKey, string> = {
        newest: tr('Yangilari avval', 'Сначала новые'),
        deadline: tr('Muddat bo‘yicha', 'По сроку'),
        responses: tr('Javoblar soni', 'По числу ответов'),
        name: tr('Nomi bo‘yicha', 'По названию'),
    };

    const formTabs: { id: FormTab; label: string; icon: LucideIcon; badge?: number }[] = [
        { id: 'basic', label: tr('Asosiy', 'Основное'), icon: FileText },
        { id: 'questions', label: t.questions, icon: ListChecks, badge: form.questions.length },
        { id: 'settings', label: tr('Sozlamalar', 'Настройки'), icon: Settings2 },
    ];

    const maxTargetDay = form.targetDays.length ? Math.max(...form.targetDays) : 90;
    const audienceHint =
        form.audience === 'all_employees'
            ? tr('Barcha tasdiqlangan xodimlar', 'Все подтверждённые сотрудники')
            : form.audience === 'managers'
              ? tr('Faqat rahbar lavozimidagi xodimlar', 'Только сотрудники на руководящих должностях')
              : tr(
                    `Ishga kirganiga ${maxTargetDay} kundan oshmagan xodimlar`,
                    `Сотрудники, работающие не более ${maxTargetDay} дн.`,
                );

    const showTemplates =
        !editing &&
        form.questions.length === 0 &&
        !form.title_uz.trim() &&
        !form.title_ru.trim();

    const copy = confirmCopy();

    const itemProps = {
        lang,
        locale,
        t,
        onPreview: openPreview,
        onResponses: openResponses,
        onResults: (s: Survey) => navigate(`/adaptation-survey/${s.id}/results`),
        onEdit: (s: Survey) => openForm(s),
        onDuplicate: duplicateSurvey,
        onStatus: requestStatus,
        onDelete: requestDelete,
    };

    const ratingStats: any[] = Array.isArray(stats?.rating_statistics)
        ? [...stats.rating_statistics].sort((a: any, b: any) => {
              const order = responsesSurvey?.questions.map((q) => q.id) || [];
              const ia = order.indexOf(String(a._id));
              const ib = order.indexOf(String(b._id));
              return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
          })
        : [];

    // =====================================================
    // PAGE UI
    // =====================================================

    return (
        <div className="space-y-5">
            <PageHeader
                eyebrow={t.eyebrow}
                title={t.title}
                subtitle={t.subtitle}
                icon={ClipboardList}
                actions={
                    <>
                        <button
                            onClick={() => void loadSurveys({ silent: true })}
                            title={tr('Yangilash', 'Обновить')}
                            className="btn btn-ghost"
                        >
                            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                        </button>

                        <button onClick={exportCSV} className="btn btn-ghost">
                            <Download className="h-4 w-4" />
                            <span className="hidden sm:inline">{t.export}</span>
                        </button>

                        <button onClick={() => void createFromTz()} className="btn btn-ghost">
                            <LayoutTemplate className="h-4 w-4" />
                            <span className="hidden sm:inline">{tr('TZ shabloni (35)', 'Шаблон ТЗ (35)')}</span>
                        </button>

                        <button onClick={openCreate} className="btn btn-primary">
                            <Plus className="h-4 w-4" />
                            {t.create}
                            <span className="kbd hidden !border-white/25 !bg-black/20 !text-white md:inline-flex">
                                N
                            </span>
                        </button>
                    </>
                }
            />

            {/* ATTENTION */}

            {stat.attention.length > 0 && (
                <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4">
                    <div className="flex items-start gap-3">
                        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-amber-500">
                                {tr('E‘tibor talab qiladi', 'Требует внимания')}
                            </p>
                            <ul className="mt-2 space-y-2">
                                {stat.attention.slice(0, 3).map((s) => {
                                    const noQuestions = s.questions.length === 0;
                                    return (
                                        <li
                                            key={s.id}
                                            className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300"
                                        >
                                            <span className="min-w-0 flex-1 truncate">
                                                <b className="text-white">
                                                    {pick(lang, s.title_uz, s.title_ru)}
                                                </b>
                                                {' — '}
                                                {noQuestions
                                                    ? tr('savollar yo‘q', 'нет вопросов')
                                                    : tr(
                                                          'muddati o‘tgan, xodimlarga ko‘rinmaydi',
                                                          'срок истёк, сотрудникам не виден',
                                                      )}
                                            </span>
                                            <button
                                                onClick={() =>
                                                    noQuestions
                                                        ? openForm(s)
                                                        : requestStatus(s, 'completed')
                                                }
                                                className="btn btn-ghost !px-2.5 !py-1.5 text-xs"
                                            >
                                                {noQuestions ? t.edit : tr('Yakunlash', 'Завершить')}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                            {stat.attention.length > 3 && (
                                <p className="mt-2 text-[11px] text-zinc-500">
                                    {tr(
                                        `va yana ${stat.attention.length - 3} ta`,
                                        `и ещё ${stat.attention.length - 3}`,
                                    )}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* STATISTICS */}

            <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
                {/* Umumiy ko'rsatkich */}
                <SpotlightCard className="relative overflow-hidden p-6">
                    <div className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full bg-[#ff2b3a]/20 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-24 right-0 h-56 w-56 rounded-full bg-violet-600/15 blur-3xl" />

                    <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-center">
                        <div className="relative mx-auto shrink-0 sm:mx-0">
                            <RateRing value={stat.rate} size={132} />
                            <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_60px_-10px_rgba(255,43,58,0.5)]" />
                        </div>

                        <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-rose-500/80">
                                {tr('Umumiy holat', 'Общая картина')}
                            </p>
                            <h3 className="mt-1 text-2xl font-black text-white">{t.completion}</h3>
                            <p className="mt-1 text-sm text-zinc-400">
                                {tr(
                                    `${stat.responses} ta javob · ${stat.target} ta mos xodim`,
                                    `${stat.responses} ответов · ${stat.target} подходящих сотрудников`,
                                )}
                            </p>

                            <div className="mt-4 grid grid-cols-3 gap-2">
                                <div className="rounded-xl bg-white/[0.04] p-3">
                                    <p className="text-xl font-black tabular-nums text-emerald-400">
                                        <AnimatedNumber value={stat.responses} />
                                    </p>
                                    <p className="text-[11px] font-semibold text-zinc-500">{tr('Yakunlangan', 'Завершено')}</p>
                                </div>
                                <div className="rounded-xl bg-white/[0.04] p-3">
                                    <p className="text-xl font-black tabular-nums text-amber-400">
                                        <AnimatedNumber value={stat.drafts} />
                                    </p>
                                    <p className="text-[11px] font-semibold text-zinc-500">{tr('Jarayonda', 'В процессе')}</p>
                                </div>
                                <div className="rounded-xl bg-white/[0.04] p-3">
                                    <p className="text-xl font-black tabular-nums text-zinc-300">
                                        <AnimatedNumber value={Math.max(0, stat.target - stat.responses - stat.drafts)} />
                                    </p>
                                    <p className="text-[11px] font-semibold text-zinc-500">{tr('Boshlamagan', 'Не начали')}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </SpotlightCard>

                {/* Holatlar */}
                <div className="grid grid-cols-2 gap-4">
                    {(
                        [
                            { id: 'all', icon: Layers, label: t.total, value: stat.total, tint: 'from-violet-500 to-indigo-700' },
                            { id: 'active', icon: Play, label: t.active, value: stat.active, tint: 'from-emerald-400 to-teal-600' },
                            { id: 'draft', icon: Pencil, label: t.draft, value: stat.counts.draft, tint: 'from-amber-400 to-orange-600' },
                            { id: 'completed', icon: CheckCircle2, label: t.completed, value: stat.counts.completed, tint: 'from-sky-400 to-indigo-600' },
                        ] as { id: FilterStatus; icon: LucideIcon; label: string; value: number; tint: string }[]
                    ).map(({ id, icon: Icon, label, value, tint }, i) => {
                        const active = filter === id;
                        return (
                            <motion.button
                                key={id}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.05 }}
                                onClick={() => setFilter(id)}
                                className="text-left"
                            >
                                <SpotlightCard
                                    className={`relative h-full overflow-hidden p-4 transition ${
                                        active ? 'ring-1 ring-white/25' : ''
                                    }`}
                                >
                                    <div className="relative z-10 flex items-center gap-3">
                                        <div
                                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${tint} shadow-lg shadow-black/30`}
                                        >
                                            <Icon className="h-5 w-5 text-white" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-2xl font-black tabular-nums text-white">
                                                <AnimatedNumber value={value} />
                                            </p>
                                            <p className="truncate text-xs font-semibold text-zinc-400">{label}</p>
                                        </div>
                                    </div>
                                </SpotlightCard>
                            </motion.button>
                        );
                    })}
                </div>
            </div>

            {/* Eng faol so'rovnoma */}
            {stat.top && (
                <motion.button
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    onClick={() => navigate(`/adaptation-survey/${stat.top!.id}/results`)}
                    className="group flex w-full items-center gap-4 rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-emerald-500/[0.08] via-transparent to-transparent p-4 text-left transition hover:border-emerald-500/40"
                >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15">
                        <TrendingUp className="h-5 w-5 text-emerald-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-black uppercase tracking-wider text-emerald-500/80">
                            {tr('Eng faol so‘rovnoma', 'Самый активный опрос')}
                        </p>
                        <p className="truncate font-black text-white">
                            {pick(lang, stat.top.title_uz, stat.top.title_ru)}
                        </p>
                    </div>
                    <div className="hidden text-right sm:block">
                        <p className="text-lg font-black tabular-nums text-white">
                            {stat.top.responses}
                            {stat.top.target > 0 && <span className="text-sm text-zinc-500"> / {stat.top.target}</span>}
                        </p>
                        <p className="text-[11px] text-zinc-500">{t.responses}</p>
                    </div>
                    <span className="flex items-center gap-1 text-xs font-bold text-emerald-500">
                        {tr('Natijalar', 'Результаты')}
                        <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                    </span>
                </motion.button>
            )}

            {/* SEARCH, FILTERS, SORT */}

            <div className="card space-y-3 p-4">
                <div className="grid gap-3 lg:grid-cols-[minmax(200px,1fr)_auto_auto]">
                    <SearchBox
                        ref={searchRef}
                        value={query}
                        onChange={setQuery}
                        placeholder={t.search}
                    />

                    <select
                        value={sort}
                        onChange={(event) => setSort(event.target.value as SortKey)}
                        className={selectCls}
                    >
                        {SORT_KEYS.map((key) => (
                            <option key={key} value={key}>
                                {sortLabels[key]}
                            </option>
                        ))}
                    </select>

                    <Segmented
                        value={view}
                        onChange={setView}
                        options={[
                            { id: 'grid', label: t.grid },
                            { id: 'list', label: t.list },
                        ]}
                    />
                </div>

                <div className="flex flex-wrap gap-2">
                    {filterChips.map((chip) => {
                        const active = filter === chip.id;
                        return (
                            <button
                                key={chip.id}
                                onClick={() => setFilter(chip.id)}
                                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                                    active
                                        ? 'border-violet-500/40 bg-violet-500/15 text-violet-500'
                                        : 'border-white/[0.08] text-zinc-400 hover:bg-white/5 hover:text-white'
                                }`}
                            >
                                {chip.label}
                                <span
                                    className={`rounded-md px-1.5 text-[10px] font-black ${
                                        active ? 'bg-violet-500/30 text-white' : 'bg-white/[0.06] text-zinc-500'
                                    }`}
                                >
                                    {stat.counts[chip.id]}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* SURVEYS */}

            {filtered.length === 0 ? (
                <div className="card">
                    <EmptyState
                        icon={ClipboardList}
                        title={query || filter !== 'all' ? t.noResults : t.emptyTitle}
                        text={query || filter !== 'all' ? t.noResultsText : t.emptyText}
                        action={
                            !query && filter === 'all' ? (
                                <button onClick={openCreate} className="btn btn-primary">
                                    <Plus className="h-4 w-4" />
                                    {t.createFirst}
                                </button>
                            ) : undefined
                        }
                    />
                </div>
            ) : view === 'grid' ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((survey, index) => (
                        <SurveyCard key={survey.id} survey={survey} index={index} {...itemProps} />
                    ))}
                </div>
            ) : (
                <div className="card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[860px] text-sm">
                            <thead>
                                <tr className="border-b border-white/[0.06] text-left text-xs font-bold uppercase tracking-wider text-zinc-500">
                                    <th className="p-4">{t.name}</th>
                                    <th className="p-4">{t.status}</th>
                                    <th className="p-4">{t.questions}</th>
                                    <th className="p-4">{t.responses}</th>
                                    <th className="p-4">{t.deadline}</th>
                                    <th className="p-4 text-right">{t.edit}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((survey, index) => (
                                    <SurveyRow key={survey.id} survey={survey} index={index} {...itemProps} />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* =================================================
          CREATE / EDIT MODAL
      ================================================= */}

            <Modal
                open={modalOpen}
                onClose={requestCloseForm}
                title={editing ? t.editTitle : t.newTitle}
                subtitle={t.formSubtitle}
                icon={ClipboardList}
                footer={
                    <>
                        <button type="button" onClick={requestCloseForm} className="btn btn-ghost">
                            {t.cancel}
                        </button>

                        <button
                            type="submit"
                            form="survey-form"
                            disabled={saving}
                            className="btn btn-primary"
                        >
                            {saving ? t.saving : t.save}
                        </button>
                    </>
                }
            >
                <form
                    id="survey-form"
                    onSubmit={submit}
                    onKeyDown={handleFormKeyDown}
                    noValidate
                    className="max-h-[70vh] space-y-5 overflow-y-auto pr-1"
                >
                    {/* Tahrirlash ogohlantirishi */}
                    {editing && (editing.status === 'active' || editing.responses > 0) && (
                        <div className="flex items-start gap-3 rounded-xl border border-sky-500/20 bg-sky-500/[0.06] p-3 text-xs text-sky-500">
                            <Info className="mt-0.5 h-4 w-4 shrink-0" />
                            <p className="leading-5">
                                {tr(
                                    'Savollarni o‘zgartirsangiz, so‘rovnoma versiyasi oshadi: xodimlarning tugallanmagan qoralamalari tozalanadi, topshirilgan javoblar saqlanib qoladi. Holat o‘zgarmaydi.',
                                    'При изменении вопросов версия опроса повышается: незавершённые черновики сотрудников будут сброшены, отправленные ответы сохранятся. Статус не изменится.',
                                )}
                            </p>
                        </div>
                    )}

                    {/* Tablar */}
                    <div className="flex gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-1">
                        {formTabs.map((tab) => {
                            const Icon = tab.icon;
                            const active = formTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setFormTab(tab.id)}
                                    className={`relative flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${
                                        active
                                            ? 'bg-violet-500/15 text-violet-500'
                                            : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                                    }`}
                                >
                                    <Icon className="h-4 w-4" />
                                    <span className="truncate">{tab.label}</span>
                                    {typeof tab.badge === 'number' && (
                                        <span className="rounded-md bg-white/[0.08] px-1.5 text-[10px] font-black">
                                            {tab.badge}
                                        </span>
                                    )}
                                    {errorTabs.has(tab.id) && (
                                        <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500" />
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* ---------- ASOSIY ---------- */}
                    {formTab === 'basic' && (
                        <div className="space-y-5">
                            {showTemplates && (
                                <div className="rounded-2xl border border-violet-500/20 bg-violet-500/[0.05] p-4">
                                    <div className="mb-3 flex items-center gap-2 text-xs font-bold text-violet-500">
                                        <LayoutTemplate className="h-4 w-4" />
                                        {tr('Shablondan boshlash', 'Начать с шаблона')}
                                        <Sparkles className="h-3.5 w-3.5" />
                                    </div>
                                    <div className="grid gap-2 sm:grid-cols-3">
                                        {TEMPLATES.map((tpl) => (
                                            <button
                                                key={tpl.id}
                                                type="button"
                                                onClick={() => applyTemplate(tpl)}
                                                className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-left transition hover:border-violet-500/40 hover:bg-violet-500/[0.08]"
                                            >
                                                <p className="text-sm font-bold text-white">
                                                    {pick(lang, tpl.name_uz, tpl.name_ru)}
                                                </p>
                                                <p className="mt-1 text-[11px] text-zinc-400">
                                                    {pick(lang, tpl.hint_uz, tpl.hint_ru)} · {tpl.questions.length}{' '}
                                                    {String(t.questions).toLowerCase()}
                                                </p>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="flex items-start gap-2 rounded-xl bg-white/[0.03] p-3 text-[11px] leading-5 text-zinc-400">
                                <Languages className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                                {tr(
                                    'Har bir matn ikki tilda kiritiladi. Bitta til bo‘sh qolsa, saqlashda ikkinchi tildagi matn bilan to‘ldiriladi.',
                                    'Каждый текст вводится на двух языках. Если один язык пуст, при сохранении он заполнится текстом другого.',
                                )}
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field
                                    label={`${t.name} (UZ)`}
                                    required
                                    error={errors.title}
                                >
                                    <input
                                        autoFocus
                                        value={form.title_uz}
                                        onChange={(e) => patchForm({ title_uz: e.target.value })}
                                        placeholder={t.namePlaceholder}
                                        className={`input ${errors.title ? 'border-rose-500/60' : ''}`}
                                    />
                                </Field>

                                <Field label={`${t.name} (RU)`}>
                                    <input
                                        value={form.title_ru}
                                        onChange={(e) => patchForm({ title_ru: e.target.value })}
                                        placeholder={t.namePlaceholder}
                                        className="input"
                                    />
                                </Field>

                                <Field label={`${t.description} (UZ)`}>
                                    <textarea
                                        value={form.description_uz}
                                        onChange={(e) => patchForm({ description_uz: e.target.value })}
                                        placeholder={t.descriptionPlaceholder}
                                        rows={3}
                                        className="input min-h-20 resize-y"
                                    />
                                </Field>

                                <Field label={`${t.description} (RU)`}>
                                    <textarea
                                        value={form.description_ru}
                                        onChange={(e) => patchForm({ description_ru: e.target.value })}
                                        placeholder={t.descriptionPlaceholder}
                                        rows={3}
                                        className="input min-h-20 resize-y"
                                    />
                                </Field>
                            </div>

                            {errors.dates && <p className="text-xs text-rose-400">{errors.dates}</p>}
                        </div>
                    )}

                    {/* ---------- SAVOLLAR ---------- */}
                    {formTab === 'questions' && (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <h3 className="font-extrabold text-white">{t.questions}</h3>
                                    <p className="mt-1 text-xs text-zinc-500">
                                        {form.questions.length} {t.questionCount}
                                    </p>
                                </div>

                                {form.questions.length > 1 && (
                                    <div className="flex gap-1">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCollapsed(new Set(form.questions.map((q) => q.id)))
                                            }
                                            className="btn btn-ghost !px-2.5 !py-1.5 text-xs"
                                        >
                                            <ChevronUp className="h-4 w-4" />
                                            {tr('Yig‘ish', 'Свернуть')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setCollapsed(new Set())}
                                            className="btn btn-ghost !px-2.5 !py-1.5 text-xs"
                                        >
                                            <ChevronDown className="h-4 w-4" />
                                            {tr('Yoyish', 'Развернуть')}
                                        </button>
                                    </div>
                                )}
                            </div>

                            {errors.questions && (
                                <p className="text-xs text-rose-400">{errors.questions}</p>
                            )}

                            <div className="space-y-3">
                                {form.questions.map((question, index) => (
                                    <QuestionEditor
                                        key={question.id}
                                        q={question}
                                        index={index}
                                        total={form.questions.length}
                                        collapsed={collapsed.has(question.id)}
                                        lang={lang}
                                        t={t}
                                        titleError={errors[`q:${question.id}:title`]}
                                        optionsError={errors[`q:${question.id}:options`]}
                                        onPatch={(patch) => patchQuestion(question.id, patch)}
                                        onChangeType={(type) => changeQuestionType(question.id, type)}
                                        onMove={(dir) => moveQuestion(index, dir)}
                                        onDuplicate={() => duplicateQuestion(index)}
                                        onRemove={() => removeQuestion(question.id)}
                                        onToggle={() => toggleCollapsed(question.id)}
                                        onOptionPatch={(optionIndex, patch) =>
                                            patchOption(question.id, optionIndex, patch)
                                        }
                                        onAddOption={() => addOption(question.id)}
                                        onRemoveOption={(optionIndex) => removeOption(question.id, optionIndex)}
                                    />
                                ))}
                            </div>

                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                {(
                                    [
                                        ['text', MessageSquare, t.text],
                                        ['rating', Star, t.rating],
                                        ['single', ListChecks, t.single],
                                        ['multiple', CheckCircle2, t.multiple],
                                    ] as const
                                ).map(([type, Icon, label]) => (
                                    <button
                                        key={type}
                                        type="button"
                                        onClick={() => addQuestion(type)}
                                        className="flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/[0.12] bg-white/[0.02] px-2 py-3 text-center text-[11px] font-bold text-zinc-400 transition hover:border-violet-500/40 hover:bg-violet-500/[0.06] hover:text-violet-500"
                                    >
                                        <Icon className="h-4 w-4" />
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* ---------- SOZLAMALAR ---------- */}
                    {formTab === 'settings' && (
                        <div className="space-y-5">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="sm:col-span-2">
                                    <Field label={t.audience}>
                                        <select
                                            value={form.audience}
                                            onChange={(e) => patchForm({ audience: e.target.value })}
                                            className={selectCls}
                                        >
                                            <option value="new_employees">{t.newEmployees}</option>
                                            <option value="all_employees">{t.allEmployees}</option>
                                            <option value="managers">{t.managers}</option>
                                        </select>
                                    </Field>
                                    <p className="mt-1.5 text-[11px] text-zinc-500">{audienceHint}</p>
                                </div>

                                <Field label={tr('Boshlanish sanasi', 'Дата начала')}>
                                    <input
                                        type="date"
                                        value={form.startDate}
                                        onChange={(e) => patchForm({ startDate: e.target.value })}
                                        className="input"
                                    />
                                </Field>

                                <Field label={t.deadlineField} error={errors.dates}>
                                    <input
                                        type="date"
                                        value={form.deadline}
                                        min={form.startDate || undefined}
                                        onChange={(e) => patchForm({ deadline: e.target.value })}
                                        className="input"
                                    />
                                </Field>
                            </div>

                            <div>
                                <p className="mb-2 flex items-center gap-2 text-xs font-bold text-zinc-400">
                                    <CalendarDays className="h-4 w-4 text-violet-400" />
                                    {tr('Maqsadli kunlar (ishga kirgandan keyin)', 'Целевые дни (после выхода на работу)')}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {TARGET_DAY_OPTIONS.map((day) => {
                                        const on = form.targetDays.includes(day);
                                        return (
                                            <button
                                                key={day}
                                                type="button"
                                                onClick={() => toggleTargetDay(day)}
                                                className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                                                    on
                                                        ? 'border-violet-500/40 bg-violet-500/15 text-violet-500'
                                                        : 'border-white/[0.08] text-zinc-400 hover:bg-white/5'
                                                }`}
                                            >
                                                {tr(`${day} kun`, `${day} дн.`)}
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="mt-1.5 text-[11px] text-zinc-500">
                                    {tr(
                                        '“Yangi xodimlar” auditoriyasi uchun eng katta qiymat ishlatiladi.',
                                        'Для аудитории «Новые сотрудники» используется наибольшее значение.',
                                    )}
                                </p>
                            </div>

                            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.07] p-3">
                                <input
                                    type="checkbox"
                                    checked={form.allowEdit}
                                    onChange={(e) => patchForm({ allowEdit: e.target.checked })}
                                    className="mt-0.5 accent-violet-500"
                                />
                                <span>
                                    <span className="block text-sm font-bold text-white">
                                        {tr('Qoralamani tahrirlashga ruxsat', 'Разрешить редактирование черновика')}
                                    </span>
                                    <span className="mt-0.5 block text-[11px] text-zinc-500">
                                        {tr(
                                            'Xodim yakuniy yuborishdan oldin javoblarini bir necha marta saqlashi va o‘zgartirishi mumkin.',
                                            'Сотрудник сможет сохранять и менять ответы до окончательной отправки.',
                                        )}
                                    </span>
                                </span>
                            </label>

                            <div className="space-y-4 rounded-xl border border-white/[0.07] p-4">
                                <p className="text-xs font-bold text-zinc-300">
                                    {tr('Boshlashdan oldingi ko‘rsatma va maqsad', 'Инструкция и цель перед началом')}
                                </p>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field label={tr('Ko‘rsatma (UZ)', 'Инструкция (UZ)')}>
                                        <textarea rows={3} className="input" value={form.tz.instruction_uz}
                                            onChange={(e) => patchTz({ instruction_uz: e.target.value })} />
                                    </Field>
                                    <Field label={tr('Ko‘rsatma (RU)', 'Инструкция (RU)')}>
                                        <textarea rows={3} className="input" value={form.tz.instruction_ru}
                                            onChange={(e) => patchTz({ instruction_ru: e.target.value })} />
                                    </Field>
                                    <Field label={tr('Maqsad va kim ko‘rishi (UZ)', 'Цель и кто видит (UZ)')}>
                                        <textarea rows={3} className="input" value={form.tz.purpose_uz}
                                            onChange={(e) => patchTz({ purpose_uz: e.target.value })} />
                                    </Field>
                                    <Field label={tr('Maqsad va kim ko‘rishi (RU)', 'Цель и кто видит (RU)')}>
                                        <textarea rows={3} className="input" value={form.tz.purpose_ru}
                                            onChange={(e) => patchTz({ purpose_ru: e.target.value })} />
                                    </Field>
                                </div>
                            </div>

                            <div className="space-y-4 rounded-xl border border-white/[0.07] p-4">
                                <label className="flex cursor-pointer items-center gap-3">
                                    <input type="checkbox" className="accent-violet-500" checked={form.tz.inviteEnabled}
                                        onChange={(e) => patchTz({ inviteEnabled: e.target.checked })} />
                                    <span className="text-sm font-bold text-white">
                                        {tr('Avtomatik taklif va eslatmalar (Telegram)', 'Автоприглашение и напоминания (Telegram)')}
                                    </span>
                                </label>
                                {form.tz.inviteEnabled && (
                                    <div className="grid gap-3 sm:grid-cols-3">
                                        <Field label={tr('Ishga kirgandan keyin (kun)', 'Через сколько дней после приёма')}>
                                            <input type="number" min={0} max={730} className="input" value={form.tz.daysAfterHire}
                                                onChange={(e) => patchTz({ daysAfterHire: Number(e.target.value) })} />
                                        </Field>
                                        <Field label={tr('Eslatma kunlari (vergul bilan)', 'Дни напоминаний (через запятую)')}>
                                            <input className="input" value={form.tz.reminderDays}
                                                onChange={(e) => patchTz({ reminderDays: e.target.value })} />
                                        </Field>
                                        <Field label={tr('Maks. eslatmalar', 'Макс. напоминаний')}>
                                            <input type="number" min={0} max={5} className="input" value={form.tz.maxReminders}
                                                onChange={(e) => patchTz({ maxReminders: Number(e.target.value) })} />
                                        </Field>
                                    </div>
                                )}
                                <p className="text-[11px] text-zinc-500">
                                    {tr(
                                        'Taklif faqat “Yangi xodimlar” auditoriyasi va faol so‘rovnoma uchun ishlaydi. Xodimda “Ishga qabul sanasi” to‘ldirilgan bo‘lishi kerak.',
                                        'Приглашения работают для аудитории «Новые сотрудники» и активного опроса. У сотрудника должна быть заполнена «Дата приёма».',
                                    )}
                                </p>
                            </div>

                            <div className="space-y-3 rounded-xl border border-white/[0.07] p-4">
                                <label className="flex cursor-pointer items-center gap-3">
                                    <input type="checkbox" className="accent-violet-500" checked={form.tz.repeatAllowed}
                                        onChange={(e) => patchTz({ repeatAllowed: e.target.checked })} />
                                    <span className="text-sm font-bold text-white">
                                        {tr('Takroriy topshirishga ruxsat (eskisi saqlanadi)', 'Повторное прохождение (старые результаты сохраняются)')}
                                    </span>
                                </label>
                                {form.tz.repeatAllowed && (
                                    <Field label={tr('Oxirgi topshirishdan keyin (kun)', 'Через сколько дней после последнего')}>
                                        <input type="number" min={1} max={730} className="input" value={form.tz.repeatAfterDays}
                                            onChange={(e) => patchTz({ repeatAfterDays: Number(e.target.value) })} />
                                    </Field>
                                )}
                            </div>
                        </div>
                    )}
                </form>
            </Modal>

            {/* =================================================
          PREVIEW MODAL
      ================================================= */}

            <Modal
                open={previewOpen}
                onClose={() => setPreviewOpen(false)}
                title={t.previewTitle}
                subtitle={previewSurvey ? pick(previewLang, previewSurvey.title_uz, previewSurvey.title_ru) : ''}
                icon={Eye}
                footer={
                    <button type="button" onClick={() => setPreviewOpen(false)} className="btn btn-ghost">
                        {t.cancel}
                    </button>
                }
            >
                {previewSurvey && (
                    <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
                        <div className="flex items-center justify-between gap-3">
                            <p className="text-[11px] text-zinc-500">
                                {tr(
                                    'Xodimlar ilovasidagi ko‘rinish namunasi. Javoblar saqlanmaydi.',
                                    'Пример отображения в приложении сотрудников. Ответы не сохраняются.',
                                )}
                            </p>
                            <div className="flex shrink-0 gap-1 rounded-lg border border-white/[0.08] p-0.5">
                                {(['uz', 'ru'] as const).map((l) => (
                                    <button
                                        key={l}
                                        type="button"
                                        onClick={() => setPreviewLang(l)}
                                        className={`rounded-md px-2.5 py-1 text-[11px] font-black uppercase transition ${
                                            previewLang === l
                                                ? 'bg-violet-500/20 text-violet-500'
                                                : 'text-zinc-500 hover:text-white'
                                        }`}
                                    >
                                        {l}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="rounded-2xl border border-violet-500/20 bg-violet-500/[0.06] p-4">
                            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-violet-400">
                                <ClipboardList className="h-4 w-4" />
                                {t.title}
                            </div>
                            <h3 className="text-xl font-black text-white">
                                {pick(previewLang, previewSurvey.title_uz, previewSurvey.title_ru)}
                            </h3>
                            <p className="mt-2 text-sm text-zinc-400">
                                {pick(previewLang, previewSurvey.description_uz, previewSurvey.description_ru) || '—'}
                            </p>
                        </div>

                        {previewSurvey.questions.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-zinc-500">
                                {t.noQuestions}
                            </div>
                        ) : (
                            previewSurvey.questions.map((question, index) => {
                                const value = previewAnswers[question.id];
                                const desc = pick(previewLang, question.description_uz, question.description_ru);

                                return (
                                    <div
                                        key={question.id}
                                        className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"
                                    >
                                        <p className="font-bold text-white">
                                            <span className="mr-2 text-violet-400">{index + 1}.</span>
                                            {pick(previewLang, question.title_uz, question.title_ru)}
                                            {question.required && <span className="ml-1 text-rose-400">*</span>}
                                        </p>
                                        {desc && <p className="mt-1 text-xs text-zinc-500">{desc}</p>}

                                        <div className="mt-3">
                                            {question.type === 'text' && (
                                                <textarea
                                                    value={typeof value === 'string' ? value : ''}
                                                    onChange={(e) => setPreviewAnswer(question.id, e.target.value)}
                                                    placeholder={`${t.text}...`}
                                                    rows={3}
                                                    className="input resize-y"
                                                />
                                            )}

                                            {question.type === 'rating' && (
                                                <div className="flex flex-wrap gap-2">
                                                    {Array.from(
                                                        { length: question.max_rating - question.min_rating + 1 },
                                                        (_, i) => question.min_rating + i,
                                                    ).map((n) => (
                                                        <button
                                                            key={n}
                                                            type="button"
                                                            onClick={() => setPreviewAnswer(question.id, n)}
                                                            className={`flex h-10 w-10 items-center justify-center rounded-xl border text-sm font-bold transition ${
                                                                value === n
                                                                    ? 'border-amber-400 bg-amber-400/20 text-amber-500'
                                                                    : 'border-white/[0.08] text-amber-400 hover:bg-white/5'
                                                            }`}
                                                        >
                                                            {n}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}

                                            {isChoice(question.type) && (
                                                <div className="space-y-2">
                                                    {question.options.map((option) => {
                                                        const selected =
                                                            question.type === 'multiple'
                                                                ? Array.isArray(value) && value.includes(option.value)
                                                                : value === option.value;

                                                        return (
                                                            <button
                                                                key={option.value}
                                                                type="button"
                                                                onClick={() => {
                                                                    if (question.type === 'single') {
                                                                        setPreviewAnswer(question.id, option.value);
                                                                        return;
                                                                    }
                                                                    const current = Array.isArray(value) ? value : [];
                                                                    setPreviewAnswer(
                                                                        question.id,
                                                                        current.includes(option.value)
                                                                            ? current.filter((v) => v !== option.value)
                                                                            : [...current, option.value],
                                                                    );
                                                                }}
                                                                className={`flex w-full items-center gap-2 rounded-xl border p-3 text-left text-sm transition ${
                                                                    selected
                                                                        ? 'border-violet-400/50 bg-violet-500/10 text-white'
                                                                        : 'border-white/[0.07] text-zinc-300 hover:bg-white/[0.03]'
                                                                }`}
                                                            >
                                                                <span
                                                                    className={`flex h-4 w-4 shrink-0 items-center justify-center border ${
                                                                        question.type === 'multiple' ? 'rounded-sm' : 'rounded-full'
                                                                    } ${
                                                                        selected
                                                                            ? 'border-violet-400 bg-violet-400'
                                                                            : 'border-zinc-500'
                                                                    }`}
                                                                />
                                                                {pick(previewLang, option.uz, option.ru)}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}
            </Modal>

            {/* =================================================
          RESULTS MODAL
      ================================================= */}

            <Modal
                open={responsesOpen}
                onClose={() => setResponsesOpen(false)}
                title={tr('Xodimlar natijalari', 'Результаты сотрудников')}
                subtitle={responsesSurvey ? pick(lang, responsesSurvey.title_uz, responsesSurvey.title_ru) : ''}
                icon={BarChart3}
            >
                <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex gap-1 rounded-xl border border-white/[0.07] bg-white/[0.02] p-1">
                            {(
                                [
                                    ['stats', tr('Statistika', 'Статистика'), BarChart3],
                                    ['answers', tr('Javoblar', 'Ответы'), Users],
                                ] as const
                            ).map(([id, label, Icon]) => (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => setResponsesTab(id)}
                                    className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                                        responsesTab === id
                                            ? 'bg-violet-500/15 text-violet-500'
                                            : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                                    }`}
                                >
                                    <Icon className="h-4 w-4" />
                                    {label}
                                </button>
                            ))}
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                disabled={!responsesSurvey}
                                onClick={() =>
                                    responsesSurvey && navigate(`/adaptation-survey/${responsesSurvey.id}/results`)
                                }
                                className="btn btn-ghost !px-3 !py-1.5 text-xs"
                            >
                                <BarChart3 className="h-4 w-4" />
                                {tr('Natijalar (bloklar)', 'Результаты (блоки)')}
                            </button>

                            <button
                                type="button"
                                disabled={!responsesSurvey}
                                onClick={() => responsesSurvey && void exportExcel(responsesSurvey)}
                                className="btn btn-ghost !px-3 !py-1.5 text-xs"
                            >
                                <Download className="h-4 w-4" />
                                Excel
                            </button>

                            <button
                                type="button"
                                disabled={exporting || !responsesSurvey}
                                onClick={() => responsesSurvey && void exportResponses(responsesSurvey)}
                                className="btn btn-ghost !px-3 !py-1.5 text-xs"
                            >
                                <Download className="h-4 w-4" />
                                {exporting ? '...' : tr('CSV eksport', 'Экспорт CSV')}
                            </button>
                        </div>
                    </div>

                    {/* ---------- STATISTIKA ---------- */}
                    {responsesTab === 'stats' &&
                        (statsLoading ? (
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                {[1, 2, 3, 4].map((n) => (
                                    <div key={n} className="h-20 animate-pulse rounded-xl bg-white/[0.04]" />
                                ))}
                            </div>
                        ) : !stats ? (
                            <div className="rounded-xl border border-white/[0.08] p-8 text-center text-sm text-zinc-500">
                                {tr('Statistikani yuklab bo‘lmadi', 'Не удалось загрузить статистику')}
                            </div>
                        ) : (
                            <div className="space-y-5">
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                    <Tile
                                        label={tr('Topshirilgan', 'Отправлено')}
                                        value={stats.submitted_responses ?? 0}
                                        tone="text-emerald-400"
                                    />
                                    <Tile
                                        label={tr('Jarayonda', 'В процессе')}
                                        value={stats.draft_responses ?? 0}
                                        tone="text-amber-400"
                                    />
                                    <Tile
                                        label={tr('Auditoriya', 'Аудитория')}
                                        value={stats.eligible_employee_count ?? 0}
                                        tone="text-sky-400"
                                    />
                                    <Tile
                                        label={tr('Qamrov', 'Охват')}
                                        value={`${stats.response_rate ?? 0}%`}
                                        tone="text-violet-400"
                                    />
                                </div>

                                <div>
                                    <h4 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-white">
                                        <Star className="h-4 w-4 text-amber-400" />
                                        {tr('Reyting savollari bo‘yicha o‘rtacha', 'Средняя оценка по вопросам')}
                                    </h4>

                                    {ratingStats.length === 0 ? (
                                        <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-zinc-500">
                                            {tr(
                                                'Topshirilgan reyting javoblari hali yo‘q',
                                                'Отправленных ответов с оценками пока нет',
                                            )}
                                        </p>
                                    ) : (
                                        <div className="space-y-3">
                                            {ratingStats.map((r) => {
                                                const q = responsesSurvey?.questions.find(
                                                    (x) => x.id === String(r._id),
                                                );
                                                const min = q?.min_rating ?? 1;
                                                const max = q?.max_rating ?? 7;
                                                const avg = Number(r.average || 0);
                                                const pct = Math.max(
                                                    0,
                                                    Math.min(100, ((avg - min) / Math.max(1, max - min)) * 100),
                                                );

                                                return (
                                                    <div
                                                        key={String(r._id)}
                                                        className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3"
                                                    >
                                                        <div className="mb-2 flex items-start justify-between gap-3">
                                                            <p className="min-w-0 text-sm font-semibold text-white">
                                                                {q
                                                                    ? pick(lang, q.title_uz, q.title_ru)
                                                                    : String(r._id)}
                                                            </p>
                                                            <span className="shrink-0 text-sm font-black tabular-nums text-amber-500">
                                                                {avg.toFixed(2)}
                                                                <span className="text-zinc-500"> / {max}</span>
                                                            </span>
                                                        </div>
                                                        <ProgressBar value={pct} />
                                                        <p className="mt-1.5 text-[11px] text-zinc-500">
                                                            {tr(`${r.count} ta javob`, `Ответов: ${r.count}`)}
                                                        </p>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}

                    {/* ---------- JAVOBLAR ---------- */}
                    {responsesTab === 'answers' && (
                        <>
                            <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-sm">
                                <span className="text-zinc-400">{tr('Jami javoblar', 'Всего ответов')}</span>
                                <strong className="text-white">{responsesTotal}</strong>
                            </div>

                            {responsesLoading ? (
                                <div className="space-y-3">
                                    {[1, 2, 3].map((n) => (
                                        <div key={n} className="h-24 animate-pulse rounded-xl bg-white/[0.04]" />
                                    ))}
                                </div>
                            ) : responses.length === 0 ? (
                                <div className="rounded-xl border border-white/[0.08] p-8 text-center text-sm text-zinc-500">
                                    {tr('Hozircha javoblar mavjud emas', 'Ответов пока нет')}
                                </div>
                            ) : (
                                responses.map((response: any) => {
                                    const employee = response.employee || {};
                                    const department = employee.department || {};
                                    const position = employee.position || {};
                                    const order = responsesSurvey?.questions.map((q) => q.id) || [];
                                    const answers: any[] = (Array.isArray(response.answers) ? [...response.answers] : [])
                                        .sort((a, b) => {
                                            const ia = order.indexOf(String(a.question_id));
                                            const ib = order.indexOf(String(b.question_id));
                                            return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
                                        });
                                    const date = response.submitted_at || response.updatedAt;

                                    return (
                                        <article
                                            key={response._id}
                                            className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <h3 className="font-bold text-white">
                                                        {employee.full_name || tr('Xodim', 'Сотрудник')}
                                                    </h3>
                                                    <p className="mt-1 text-xs text-zinc-500">
                                                        {pick(
                                                            lang,
                                                            department.name_uz || tr('Bo‘lim', 'Отдел'),
                                                            department.name_ru || tr('Bo‘lim', 'Отдел'),
                                                        )}{' '}
                                                        ·{' '}
                                                        {pick(
                                                            lang,
                                                            position.name_uz || tr('Lavozim', 'Должность'),
                                                            position.name_ru || tr('Lavozim', 'Должность'),
                                                        )}
                                                    </p>
                                                    {employee.passport && (
                                                        <p className="mt-1 font-mono text-[11px] text-zinc-600">
                                                            {maskPassport(employee.passport)}
                                                        </p>
                                                    )}
                                                </div>

                                                <span
                                                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                                                        response.status === 'submitted'
                                                            ? 'bg-emerald-500/10 text-emerald-400'
                                                            : 'bg-amber-500/10 text-amber-400'
                                                    }`}
                                                >
                                                    {response.status === 'submitted'
                                                        ? tr('Topshirilgan', 'Отправлено')
                                                        : tr('Qoralama', 'Черновик')}
                                                </span>
                                            </div>

                                            <div className="mt-3 space-y-3 border-t border-white/[0.07] pt-3">
                                                {answers.map((answer: any, index: number) => {
                                                    const question = responsesSurvey?.questions.find(
                                                        (q) => q.id === String(answer.question_id),
                                                    );
                                                    return (
                                                        <div key={`${answer.question_id || index}-${index}`}>
                                                            <p className="text-xs font-semibold text-zinc-400">
                                                                {question
                                                                    ? pick(lang, question.title_uz, question.title_ru)
                                                                    : `${tr('Savol', 'Вопрос')} ${index + 1}`}
                                                            </p>
                                                            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-white">
                                                                {answerText(question, answer, lang)}
                                                            </p>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            {date && (
                                                <p className="mt-3 text-right text-[11px] text-zinc-500">
                                                    {new Date(date).toLocaleString(locale)}
                                                </p>
                                            )}
                                        </article>
                                    );
                                })
                            )}

                            {!responsesLoading && responsesPages > 1 && (
                                <div className="flex items-center justify-between gap-3 pt-2">
                                    <button
                                        className="btn btn-ghost"
                                        disabled={responsesPage <= 1}
                                        onClick={() =>
                                            responsesSurvey && void loadResponsesPage(responsesSurvey, responsesPage - 1)
                                        }
                                    >
                                        {tr('Oldingi', 'Назад')}
                                    </button>
                                    <span className="text-xs text-zinc-500">
                                        {responsesPage} / {responsesPages}
                                    </span>
                                    <button
                                        className="btn btn-ghost"
                                        disabled={responsesPage >= responsesPages}
                                        onClick={() =>
                                            responsesSurvey && void loadResponsesPage(responsesSurvey, responsesPage + 1)
                                        }
                                    >
                                        {tr('Keyingi', 'Далее')}
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </Modal>

            {/* =================================================
          CONFIRMATION (delete / status / discard)
      ================================================= */}

            <ConfirmDialog
                open={Boolean(confirm)}
                loading={busy}
                title={copy.title}
                message={copy.message}
                onConfirm={runConfirm}
                onCancel={() => setConfirm(null)}
            />
        </div>
    );
}