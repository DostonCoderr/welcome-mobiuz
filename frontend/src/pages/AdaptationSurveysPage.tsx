import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronRight, ClipboardList, CheckCircle2, Clock, RefreshCw, AlertCircle, Timer,
  ShieldCheck, Sparkles, PlayCircle, Flame, Hourglass,
} from 'lucide-react';
import PageHeader from '../components/layout/PageHeader';
import { getAvailableAdaptationSurveys, type AdaptationSurvey } from '../services/api';
import { kindOf, daysLeft, minutesOf, SURVEYS_EVENT, type SurveyKind } from '../services/surveyMeta';
import { useTelegram } from '../hooks/useTelegram';

type Filter = 'all' | SurveyKind;
const RED = '#e30613';
const ORDER: Record<SurveyKind, number> = { draft: 0, new: 1, done: 2 };

// ---------- Progress halqasi ----------
function Ring({ value, size = 58 }: { value: number; size?: number }) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border-color)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={RED} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * value) / 100 }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-extrabold"
        style={{ color: 'var(--text-primary)' }}>
        {value}%
      </span>
    </div>
  );
}

function Chip({ icon: Icon, children, danger }: { icon: typeof Clock; children: ReactNode; danger?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1"
      style={{
        background: danger ? 'rgba(239,68,68,.12)' : 'var(--bg-secondary)',
        color: danger ? '#ef4444' : 'var(--text-secondary)',
      }}
    >
      <Icon className="h-3.5 w-3.5" />
      {children}
    </span>
  );
}

export default function AdaptationSurveysPage() {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { hapticFeedback } = useTelegram();
  const isUz = i18n.language.startsWith('uz');

  const [surveys, setSurveys] = useState<AdaptationSurvey[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const t = {
    title: isUz ? 'Moslashuv so‘rovnomalari' : 'Опросы адаптации',
    subtitle: isUz ? 'Fikringiz biz uchun muhim' : 'Ваше мнение важно для нас',
    all: isUz ? 'Hammasi' : 'Все',
    new: isUz ? 'Yangi' : 'Новые',
    draft: isUz ? 'Jarayonda' : 'В процессе',
    done: isUz ? 'Yakunlangan' : 'Завершены',
    start: isUz ? 'Boshlash' : 'Начать',
    continue: isUz ? 'Davom ettirish' : 'Продолжить',
    view: isUz ? 'Yuborilgan' : 'Отправлено',
    questions: isUz ? 'savol' : 'вопр.',
    min: isUz ? 'daq' : 'мин',
    today: isUz ? 'Bugun oxirgi kun' : 'Сегодня последний день',
    left: (n: number) => (isUz ? `${n} kun qoldi` : `Осталось ${n} дн.`),
    expired: isUz ? 'Muddat tugagan' : 'Срок истёк',
    continueTitle: isUz ? 'To‘xtagan joyingizdan davom eting' : 'Продолжите с того места, где остановились',
    answered: isUz ? 'javob berildi' : 'отвечено',
    retry: isUz ? 'Qayta yuklash' : 'Повторить',
    loadError: isUz ? 'So‘rovnomalarni yuklab bo‘lmadi' : 'Не удалось загрузить опросы',
    emptyAll: isUz ? 'Hozircha so‘rovnomalar yo‘q' : 'Пока нет опросов',
    emptyAllText: isUz
      ? 'Siz uchun yangi so‘rovnoma paydo bo‘lsa, botga xabar keladi va u shu yerda ko‘rinadi.'
      : 'Когда для вас появится опрос, бот пришлёт уведомление, и он появится здесь.',
    emptyFilter: isUz ? 'Bu bo‘limda hech narsa yo‘q' : 'В этом разделе пока пусто',
    allDone: isUz ? 'Barcha so‘rovnomalar yakunlandi. Rahmat!' : 'Все опросы пройдены. Спасибо!',
    privacy: isUz
      ? 'Javoblaringiz faqat vakolatli HR xodimlariga ko‘rinadi va moslashuv jarayonini yaxshilash uchun ishlatiladi.'
      : 'Ваши ответы видят только уполномоченные сотрудники HR; они используются для улучшения адаптации.',
  };

  const load = useCallback(async (silent = false) => {
    try {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      setSurveys(await getAvailableAdaptationSurveys());
    } catch (err) {
      setError(err instanceof Error ? err.message : t.loadError);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const h = () => load(true);
    window.addEventListener(SURVEYS_EVENT, h);
    return () => window.removeEventListener(SURVEYS_EVENT, h);
  }, [load]);

  const sorted = useMemo(
    () => [...surveys].sort((a, b) =>
      ORDER[kindOf(a)] - ORDER[kindOf(b)] || (daysLeft(a.deadline) ?? 9999) - (daysLeft(b.deadline) ?? 9999)),
    [surveys],
  );

  const counts = useMemo(() => {
    const c = { new: 0, draft: 0, done: 0 };
    surveys.forEach((s) => { c[kindOf(s)] += 1; });
    return c;
  }, [surveys]);

  const featured = sorted.find((s) => kindOf(s) === 'draft');
  const visible = sorted.filter((s) => filter === 'all' || kindOf(s) === filter);

  const open = (s: AdaptationSurvey) => {
    hapticFeedback('light');
    navigate(`/adaptation-surveys/${s._id}`);
  };

  const pick = (f: Filter) => {
    hapticFeedback('light');
    setFilter(f);
  };

  const refreshBtn = (
    <motion.button
      whileTap={{ scale: 0.9 }}
      onClick={() => { hapticFeedback('light'); load(true); }}
      className="on-red-btn press flex h-10 w-10 items-center justify-center rounded-full"
      aria-label="Refresh"
    >
      <RefreshCw className={`h-[18px] w-[18px] ${refreshing ? 'animate-spin' : ''}`} />
    </motion.button>
  );

  return (
    <div className="min-h-dvh pb-28">
      <PageHeader title={t.title} subtitle={t.subtitle} back right={refreshBtn} />

      <motion.main
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 -mt-5 space-y-3 px-4"
      >
        {loading ? (
          <>
            <div className="skeleton h-[84px] rounded-2xl" />
            <div className="skeleton h-28 rounded-2xl" />
            <div className="skeleton h-36 rounded-2xl" />
            <div className="skeleton h-36 rounded-2xl" />
          </>
        ) : error ? (
          <div className="card rounded-2xl p-6 text-center">
            <AlertCircle className="mx-auto mb-3 h-10 w-10 text-red-500" />
            <p className="mb-4 text-sm" style={{ color: 'var(--text-secondary)' }}>{error}</p>
            <button
              onClick={() => load()}
              className="inline-flex items-center gap-2 rounded-xl bg-mobiuz-600 px-5 py-2.5 text-sm font-bold text-white"
            >
              <RefreshCw className="h-4 w-4" /> {t.retry}
            </button>
          </div>
        ) : surveys.length === 0 ? (
          <div className="card rounded-2xl p-8 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: 'var(--red-soft)' }}>
              <ClipboardList className="h-8 w-8 text-mobiuz-600" />
            </div>
            <h3 className="mb-2 text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>{t.emptyAll}</h3>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{t.emptyAllText}</p>
          </div>
        ) : (
          <>
            {/* ---------- Statistika (bosilsa filtrlaydi) ---------- */}
            <div className="card grid grid-cols-3 gap-1 rounded-2xl p-1.5">
              {([
                ['new', t.new, Sparkles, '#f59e0b'],
                ['draft', t.draft, Hourglass, RED],
                ['done', t.done, CheckCircle2, '#22c55e'],
              ] as const).map(([k, label, Icon, color]) => {
                const active = filter === k;
                return (
                  <button
                    key={k}
                    onClick={() => pick(active ? 'all' : k)}
                    className="relative rounded-xl px-2 py-2.5 text-center transition press"
                    style={{ background: active ? 'var(--red-soft)' : 'transparent' }}
                  >
                    <Icon className="mx-auto mb-1 h-4 w-4" style={{ color }} />
                    <div className="text-[20px] font-extrabold leading-none" style={{ color: 'var(--text-primary)' }}>
                      {counts[k]}
                    </div>
                    <div className="mt-1 text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>{label}</div>
                  </button>
                );
              })}
            </div>

            {/* ---------- Davom ettirish ---------- */}
            {featured && (filter === 'all' || filter === 'draft') && (
              <motion.button
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={() => open(featured)}
                className="card relative w-full overflow-hidden rounded-2xl p-4 text-left press"
              >
                <span className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-mobiuz-600" />
                <div className="mb-3 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-mobiuz-600">
                  <PlayCircle className="h-3.5 w-3.5" /> {t.continueTitle}
                </div>
                <div className="flex items-center gap-4">
                  <Ring value={featured.completion_percentage || 0} />
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-[15px] font-extrabold leading-snug" style={{ color: 'var(--text-primary)' }}>
                      {isUz ? featured.title_uz : featured.title_ru}
                    </h3>
                    <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {Math.round(((featured.completion_percentage || 0) / 100) * featured.questions.length)}
                      {' / '}{featured.questions.length} {t.answered}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-mobiuz-600 text-white shadow-lg shadow-red-600/30">
                    <ChevronRight className="h-5 w-5" />
                  </span>
                </div>
              </motion.button>
            )}

            {/* ---------- Filtr ---------- */}
            <div className="card flex gap-1 rounded-2xl p-1">
              {(['all', 'new', 'draft', 'done'] as Filter[]).map((f) => {
                const active = filter === f;
                return (
                  <button
                    key={f}
                    onClick={() => pick(f)}
                    className="relative flex-1 rounded-xl py-2 text-[12px] font-bold"
                    style={{ color: active ? '#fff' : 'var(--text-secondary)' }}
                  >
                    {active && (
                      <motion.span
                        layoutId="survey-filter"
                        className="absolute inset-0 rounded-xl"
                        style={{ background: 'linear-gradient(160deg, #f5222f 0%, #e30613 55%, #b00410 100%)' }}
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )}
                    <span className="relative">{t[f]}</span>
                  </button>
                );
              })}
            </div>

            {/* ---------- Ro'yxat ---------- */}
            <AnimatePresence mode="popLayout">
              {visible.length === 0 ? (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="card rounded-2xl p-6 text-center">
                  <CheckCircle2 className="mx-auto mb-2 h-9 w-9 text-green-500" />
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    {counts.new + counts.draft === 0 && filter !== 'done' ? t.allDone : t.emptyFilter}
                  </p>
                </motion.div>
              ) : (
                visible.map((s, i) => {
                  const kind = kindOf(s);
                  const left = daysLeft(s.deadline);
                  const urgent = kind !== 'done' && left !== null && left <= 3;
                  const progress = s.completion_percentage || 0;
                  const accent = kind === 'done' ? '#22c55e' : kind === 'draft' ? RED : '#f59e0b';
                  const desc = isUz ? s.description_uz : s.description_ru;

                  return (
                    <motion.button
                      key={s._id}
                      layout
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ delay: i * 0.04 }}
                      onClick={() => open(s)}
                      className="card relative w-full overflow-hidden rounded-2xl p-4 text-left press"
                      style={{ opacity: kind === 'done' ? 0.85 : 1 }}
                    >
                      <span className="pointer-events-none absolute inset-y-0 left-0 w-1" style={{ background: accent }} />

                      <div className="flex items-start gap-3">
                        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl"
                          style={{
                            background: kind === 'done'
                              ? 'rgba(34,197,94,.12)'
                              : 'linear-gradient(160deg, #f5222f 0%, #e30613 55%, #b00410 100%)',
                            boxShadow: kind === 'done' ? 'none' : '0 8px 16px -8px rgba(227,6,19,.7)',
                          }}>
                          {kind === 'done'
                            ? <CheckCircle2 className="h-6 w-6 text-green-500" />
                            : <ClipboardList className="h-6 w-6 text-white" />}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-[15px] font-extrabold leading-snug" style={{ color: 'var(--text-primary)' }}>
                              {isUz ? s.title_uz : s.title_ru}
                            </h3>
                            {kind === 'new' && (
                              <span className="flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase"
                                style={{ background: 'rgba(245,158,11,.15)', color: '#f59e0b' }}>
                                {t.new}
                              </span>
                            )}
                          </div>
                          {desc && <p className="mt-1 line-clamp-2 text-xs" style={{ color: 'var(--text-secondary)' }}>{desc}</p>}
                        </div>
                      </div>

                      <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        <Chip icon={ClipboardList}>{s.questions.length} {t.questions}</Chip>
                        <Chip icon={Timer}>~{minutesOf(s)} {t.min}</Chip>
                        {s.deadline && kind !== 'done' && left !== null && (
                          <Chip icon={urgent ? Flame : Clock} danger={urgent}>
                            {left < 0 ? t.expired : left === 0 ? t.today : t.left(left)}
                          </Chip>
                        )}
                      </div>

                      {kind === 'draft' && (
                        <div className="mt-3.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: 'var(--border-color)' }}>
                            <motion.div className="h-full rounded-full bg-mobiuz-600"
                              initial={{ width: 0 }} animate={{ width: `${progress}%` }}
                              transition={{ duration: 0.8, ease: 'easeOut' }} />
                          </div>
                          <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>{progress}%</span>
                        </div>
                      )}

                      <div className="mt-3.5 flex justify-end">
                        <span
                          className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold ${
                            kind === 'done' ? 'text-green-500' : 'bg-mobiuz-600 text-white shadow-md shadow-red-600/20'
                          }`}
                          style={kind === 'done' ? { background: 'rgba(34,197,94,.12)' } : undefined}
                        >
                          {kind === 'done' ? t.view : kind === 'draft' ? t.continue : t.start}
                          {kind !== 'done' && <ChevronRight className="h-3.5 w-3.5" />}
                        </span>
                      </div>
                    </motion.button>
                  );
                })
              )}
            </AnimatePresence>

            <div className="flex items-start gap-2.5 rounded-2xl px-3 py-3"
              style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
              <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-mobiuz-600" />
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{t.privacy}</p>
            </div>
          </>
        )}
      </motion.main>
    </div>
  );
}