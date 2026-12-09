import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import {
  CheckCircle2, Send, AlertCircle, ChevronLeft, ChevronRight, ShieldCheck, Pencil,
  ListChecks, Save, Layers, Timer, Cloud, CloudOff,
} from 'lucide-react';
import { toast } from 'sonner';
import PageHeader from '../components/layout/PageHeader';
import {
  getAdaptationSurvey, saveAdaptationResponse,
  type AdaptationSurvey, type AdaptationAnswer, type AdaptationQuestion,
} from '../services/api';
import { BLOCK_NAMES, emitSurveysUpdated, minutesOf } from '../services/surveyMeta';
import { useTelegram } from '../hooks/useTelegram';

type Stage = 'intro' | 'question' | 'review' | 'done';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const RED = '#e30613';
const GRAD = 'linear-gradient(160deg, #f5222f 0%, #e30613 55%, #b00410 100%)';

const isAnswered = (q: AdaptationQuestion, a?: AdaptationAnswer): boolean => {
  if (!a) return false;
  if (q.type === 'text') return Boolean(a.text?.trim());
  if (q.type === 'rating') return typeof a.rating === 'number';
  return Boolean(a.selected_options?.length);
};

export default function AdaptationSurveyRespondPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { hapticFeedback } = useTelegram();
  const isUz = i18n.language.startsWith('uz');

  const [survey, setSurvey] = useState<AdaptationSurvey | null>(null);
  const [answers, setAnswers] = useState<AdaptationAnswer[]>([]);
  const [hasDraft, setHasDraft] = useState(false);
  const [stage, setStage] = useState<Stage>('intro');
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState(1);
  const [fromReview, setFromReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [error, setError] = useState('');

  const dirty = useRef(false);
  const advanceTimer = useRef<number | undefined>(undefined);

  const t = {
    loading: isUz ? 'So‘rovnoma yuklanmoqda...' : 'Загрузка опроса...',
    start: isUz ? 'Boshlash' : 'Начать',
    resume: isUz ? 'Davom etish' : 'Продолжить',
    why: isUz ? 'Nima uchun va kim ko‘radi' : 'Зачем и кто видит',
    defaultPurpose: isUz
      ? 'Javoblar moslashuvingizni baholash uchun yig‘iladi. Natijalarni faqat vakolatli HR xodimlari ko‘ra oladi.'
      : 'Ответы собираются для оценки вашей адаптации. Результаты видят только уполномоченные сотрудники HR.',
    howTo: isUz ? 'Qanday to‘ldiriladi' : 'Как заполнять',
    scale: isUz ? 'Baholash shkalasi' : 'Шкала оценки',
    tips: isUz
      ? ['Har bir fikrga 1 dan 7 gacha baho bering', 'Javob tanlansa, keyingi savolga o‘zi o‘tadi', 'Javoblar avtomatik saqlanadi — istalgan payt davom eting', 'Yuborishdan oldin hammasini tekshirib, tuzata olasiz']
      : ['Оцените каждое утверждение от 1 до 7', 'После выбора ответа откроется следующий вопрос', 'Ответы сохраняются автоматически — продолжить можно в любой момент', 'Перед отправкой всё можно проверить и исправить'],
    questions: isUz ? 'savol' : 'вопросов',
    min: isUz ? 'daqiqa' : 'мин',
    blocks: isUz ? 'blok' : 'блока',
    next: isUz ? 'Keyingi' : 'Далее',
    prev: isUz ? 'Orqaga' : 'Назад',
    toReview: isUz ? 'Tekshirish' : 'Проверить',
    backToReview: isUz ? 'Ro‘yxatga qaytish' : 'К списку ответов',
    reviewTitle: isUz ? 'Javoblarni tekshiring' : 'Проверьте ответы',
    reviewHint: isUz ? 'Istalgan javobni bosib o‘zgartiring' : 'Нажмите на ответ, чтобы изменить',
    missing: isUz ? 'javob berilmagan' : 'без ответа',
    missingN: (n: number) => (isUz ? `${n} ta savolga javob berilmagan` : `Без ответа: ${n}`),
    submit: isUz ? 'Yakuniy yuborish' : 'Отправить',
    submitNote: isUz ? 'Yuborilgandan keyin javoblarni o‘zgartirib bo‘lmaydi' : 'После отправки изменить ответы будет нельзя',
    saveExit: isUz ? 'Saqlab chiqish' : 'Сохранить и выйти',
    saved: isUz ? 'Saqlandi' : 'Сохранено',
    saving: isUz ? 'Saqlanmoqda…' : 'Сохранение…',
    saveErr: isUz ? 'Saqlanmadi' : 'Не сохранено',
    requiredError: isUz ? 'Iltimos, barcha savollarga javob bering' : 'Пожалуйста, ответьте на все вопросы',
    error: isUz ? 'Xatolik yuz berdi' : 'Произошла ошибка',
    already: isUz ? 'Siz bu so‘rovnomani yuborgansiz' : 'Вы уже отправили этот опрос',
    alreadyText: isUz ? 'Javoblaringiz muvaffaqiyatli qabul qilingan. Rahmat!' : 'Ваши ответы успешно приняты. Спасибо!',
    back: isUz ? 'So‘rovnomalarga qaytish' : 'Вернуться к опросам',
    home: isUz ? 'Bosh sahifa' : 'На главную',
    doneTitle: isUz ? 'Rahmat! Javoblaringiz yuborildi' : 'Спасибо! Ответы отправлены',
    doneText: isUz
      ? 'So‘rovnoma yakunlandi. Fikringiz moslashuv jarayonini yaxshilashga yordam beradi.'
      : 'Опрос завершён. Ваше мнение поможет улучшить адаптацию.',
    textPlaceholder: isUz ? 'Javobingizni yozing...' : 'Введите ваш ответ...',
    swipe: isUz ? 'Chapga/o‘ngga suring' : 'Листайте влево/вправо',
  };

  // ---------- Yuklash ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const result = await getAdaptationSurvey(id);
        if (cancelled) return;
        setSurvey(result.survey);
        const saved = result.response?.answers || [];
        setAnswers(saved);
        setHasDraft(saved.length > 0);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : t.error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; window.clearTimeout(advanceTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const questions = useMemo(
    () => [...(survey?.questions || [])].sort((a, b) => a.order - b.order),
    [survey],
  );
  const total = questions.length;
  const getAnswer = (qid: string) => answers.find((a) => a.question_id === qid);
  const answeredCount = questions.filter((q) => isAnswered(q, getAnswer(q.question_id))).length;
  const missing = questions.filter((q) => q.required && !isAnswered(q, getAnswer(q.question_id)));
  const percent = Math.round((answeredCount / Math.max(1, total)) * 100);
  const blockKeys = useMemo(() => [...new Set(questions.map((q) => q.block).filter(Boolean))] as string[], [questions]);

  // ---------- Avto-saqlash (1.2 s debounce) ----------
  const persist = async () => {
    if (!survey || !dirty.current || answers.length === 0) return;
    dirty.current = false;
    setSaveState('saving');
    try {
      await saveAdaptationResponse(survey._id, answers, false);
      setSaveState('saved');
      setHasDraft(true);
      emitSurveysUpdated();
    } catch {
      dirty.current = true;
      setSaveState('error');
    }
  };

  useEffect(() => {
    if (stage !== 'question' && stage !== 'review') return;
    if (!dirty.current) return;
    const timer = window.setTimeout(persist, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, stage]);

  const updateAnswer = (qid: string, patch: Partial<AdaptationAnswer>) => {
    dirty.current = true;
    setAnswers((prev) =>
      prev.some((a) => a.question_id === qid)
        ? prev.map((a) => (a.question_id === qid ? { ...a, ...patch } : a))
        : [...prev, { question_id: qid, ...patch }],
    );
  };

  // ---------- Navigatsiya ----------
  const go = (next: number) => {
    window.clearTimeout(advanceTimer.current);
    if (next < 0) return;
    if (next >= total) { openReview(); return; }
    setDir(next > idx ? 1 : -1);
    setIdx(next);
  };

  const openReview = () => {
    window.clearTimeout(advanceTimer.current);
    setFromReview(false);
    setStage('review');
    window.scrollTo({ top: 0 });
  };

  const start = () => {
    hapticFeedback('light');
    const firstOpen = questions.findIndex((q) => !isAnswered(q, getAnswer(q.question_id)));
    setIdx(hasDraft && firstOpen >= 0 ? firstOpen : 0);
    setDir(1);
    setStage(hasDraft && firstOpen < 0 ? 'review' : 'question');
  };

  const pickRating = (q: AdaptationQuestion, value: number) => {
    const wasAnswered = isAnswered(q, getAnswer(q.question_id));
    hapticFeedback('light');
    updateAnswer(q.question_id, { rating: value });
    // Yangi javobda avtomatik keyingisiga o'tadi; ko'rib chiqishdan kelgan bo'lsa ro'yxatga qaytadi
    window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(() => {
      if (fromReview) openReview();
      else if (!wasAnswered) go(idx + 1);
    }, 320);
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -70) go(idx + 1);
    else if (info.offset.x > 70) go(idx - 1);
  };

  const saveAndExit = async () => {
    dirty.current = true;
    await persist();
    toast.success(t.saved);
    navigate('/adaptation-surveys', { replace: true });
  };

  const submit = async () => {
    if (!survey || submitting) return;
    if (missing.length) {
      toast.error(t.requiredError);
      const i = questions.findIndex((q) => q.question_id === missing[0].question_id);
      setFromReview(true);
      setIdx(i);
      setStage('question');
      return;
    }
    try {
      setSubmitting(true);
      await saveAdaptationResponse(survey._id, answers, true);
      dirty.current = false;
      hapticFeedback('light');
      emitSurveysUpdated();
      setStage('done');
      window.scrollTo({ top: 0 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.error);
    } finally {
      setSubmitting(false);
    }
  };

  // ==================== HOLATLAR ====================
  if (loading) {
    return (
      <div className="min-h-dvh pb-28">
        <PageHeader title={t.loading} back />
        <div className="relative z-10 -mt-5 space-y-3 px-4">
          <div className="skeleton h-24 rounded-2xl" />
          <div className="skeleton h-64 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !survey) {
    const submitted = error.toLowerCase().includes('already submitted');
    return (
      <div className="min-h-dvh pb-28">
        <PageHeader title={submitted ? t.already : t.error} back />
        <div className="relative z-10 -mt-5 px-4">
          <div className="card rounded-2xl p-8 text-center">
            {submitted
              ? <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-green-500" />
              : <AlertCircle className="mx-auto mb-3 h-12 w-12 text-red-500" />}
            <p className="mb-5 text-sm" style={{ color: 'var(--text-secondary)' }}>
              {submitted ? t.alreadyText : error || t.error}
            </p>
            <button onClick={() => navigate('/adaptation-surveys')}
              className="rounded-xl bg-mobiuz-600 px-5 py-3 text-sm font-bold text-white">
              {t.back}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const title = isUz ? survey.title_uz : survey.title_ru;
  const labels = survey.scale_labels || [];
  const labelOf = (v?: number) => {
    const l = labels.find((x) => x.value === v);
    return l ? (isUz ? l.uz : l.ru) : '';
  };
  const qTitle = (q: AdaptationQuestion) => (isUz ? q.title_uz : q.title_ru);
  const blockName = (k?: string) => (k && BLOCK_NAMES[k] ? (isUz ? BLOCK_NAMES[k].uz : BLOCK_NAMES[k].ru) : '');

  const saveBadge = saveState !== 'idle' && (
    <span className="on-red-btn flex h-10 items-center gap-1.5 rounded-full px-3 text-[11px] font-bold">
      {saveState === 'error' ? <CloudOff className="h-4 w-4" /> : <Cloud className={`h-4 w-4 ${saveState === 'saving' ? 'animate-pulse' : ''}`} />}
      {saveState === 'saving' ? t.saving : saveState === 'saved' ? t.saved : t.saveErr}
    </span>
  );

  // ---------- 1) KIRISH ----------
  if (stage === 'intro') {
    const instruction = isUz ? survey.instruction_uz : survey.instruction_ru;
    const purpose = (isUz ? survey.purpose_uz : survey.purpose_ru) || t.defaultPurpose;

    return (
      <div className="min-h-dvh pb-28">
        <PageHeader title={title} subtitle={isUz ? survey.description_uz : survey.description_ru} back />
        <motion.main initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          className="relative z-10 -mt-5 space-y-3 px-4">

          <div className="card grid grid-cols-3 gap-1 rounded-2xl p-3 text-center">
            {[
              [ListChecks, total, t.questions],
              [Timer, `~${minutesOf(survey)}`, t.min],
              [Layers, blockKeys.length || 1, t.blocks],
            ].map(([Icon, v, l]: any, i) => (
              <div key={i}>
                <Icon className="mx-auto mb-1 h-4 w-4 text-mobiuz-600" />
                <div className="text-lg font-extrabold leading-none" style={{ color: 'var(--text-primary)' }}>{v}</div>
                <div className="mt-1 text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>{l}</div>
              </div>
            ))}
          </div>

          {instruction && (
            <div className="card rounded-2xl p-4 text-[13px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
              {instruction}
            </div>
          )}

          <div className="card rounded-2xl p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck className="h-4 w-4 text-mobiuz-600" /> {t.why}
            </div>
            <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{purpose}</p>
          </div>

          {labels.length > 0 && (
            <div className="card rounded-2xl p-4">
              <div className="mb-3 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>{t.scale}</div>
              <div className="space-y-1.5">
                {labels.map((l) => (
                  <div key={l.value} className="flex items-center gap-3">
                    <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-xs font-extrabold text-white"
                      style={{ background: GRAD, opacity: 0.35 + (l.value / 7) * 0.65 }}>
                      {l.value}
                    </span>
                    <span className="text-[13px]" style={{ color: 'var(--text-primary)' }}>{isUz ? l.uz : l.ru}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card rounded-2xl p-4">
            <div className="mb-2 text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>{t.howTo}</div>
            <ul className="space-y-1.5">
              {t.tips.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-mobiuz-600" /> {tip}
                </li>
              ))}
            </ul>
          </div>

          {hasDraft && (
            <div className="card rounded-2xl p-4">
              <div className="mb-2 flex justify-between text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                <span>{answeredCount} / {total}</span><span className="text-mobiuz-600">{percent}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full" style={{ background: 'var(--border-color)' }}>
                <div className="h-full rounded-full" style={{ width: `${percent}%`, background: GRAD }} />
              </div>
            </div>
          )}

          <motion.button whileTap={{ scale: 0.98 }} onClick={start}
            className="w-full rounded-2xl py-4 text-[15px] font-extrabold text-white"
            style={{ background: GRAD, boxShadow: '0 12px 24px -12px rgba(227,6,19,.8)' }}>
            {hasDraft ? t.resume : t.start}
          </motion.button>
        </motion.main>
      </div>
    );
  }

  // ---------- 4) TASDIQ ----------
  if (stage === 'done') {
    return (
      <div className="min-h-dvh pb-28">
        <PageHeader title={title} />
        <div className="relative z-10 -mt-5 px-4">
          <div className="card rounded-2xl p-8 text-center">
            <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16 }}
              className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full"
              style={{ background: 'rgba(34,197,94,.12)' }}>
              <CheckCircle2 className="h-11 w-11 text-green-500" />
            </motion.div>
            <h2 className="mb-2 text-lg font-extrabold" style={{ color: 'var(--text-primary)' }}>{t.doneTitle}</h2>
            <p className="mb-6 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{t.doneText}</p>
            <div className="space-y-2">
              <button onClick={() => navigate('/adaptation-surveys', { replace: true })}
                className="w-full rounded-xl py-3 text-sm font-bold text-white" style={{ background: GRAD }}>
                {t.back}
              </button>
              <button onClick={() => navigate('/', { replace: true })}
                className="w-full rounded-xl py-3 text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
                {t.home}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const progressCard = (
    <div className="card rounded-2xl p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>{answeredCount} / {total}</span>
        <span className="text-sm font-extrabold text-mobiuz-600">{percent}%</span>
      </div>
      {/* Bloklar bo'yicha segmentli progress */}
      <div className="flex gap-1">
        {(blockKeys.length ? blockKeys : ['all']).map((b) => {
          const qs = blockKeys.length ? questions.filter((q) => q.block === b) : questions;
          const done = qs.filter((q) => isAnswered(q, getAnswer(q.question_id))).length;
          return (
            <div key={b} className="h-2 overflow-hidden rounded-full" style={{ flex: qs.length, background: 'var(--border-color)' }}>
              <motion.div className="h-full rounded-full" style={{ background: GRAD }}
                animate={{ width: `${(done / Math.max(1, qs.length)) * 100}%` }} transition={{ duration: 0.4 }} />
            </div>
          );
        })}
      </div>
    </div>
  );

  // ---------- 3) KO'RIB CHIQISH ----------
  if (stage === 'review') {
    return (
      <div className="min-h-dvh pb-28">
        <PageHeader title={t.reviewTitle} subtitle={t.reviewHint} back right={saveBadge} />
        <main className="relative z-10 -mt-5 space-y-3 px-4">
          {progressCard}

          {(blockKeys.length ? blockKeys : ['']).map((b) => {
            const qs = b ? questions.filter((q) => q.block === b) : questions;
            return (
              <div key={b || 'all'} className="card overflow-hidden rounded-2xl">
                {b && (
                  <div className="flex items-center gap-2 px-4 pb-1 pt-3 text-[11px] font-extrabold uppercase tracking-wide text-mobiuz-600">
                    <Layers className="h-3.5 w-3.5" /> {blockName(b)}
                  </div>
                )}
                {qs.map((q) => {
                  const i = questions.indexOf(q);
                  const a = getAnswer(q.question_id);
                  const ok = isAnswered(q, a);
                  const value =
                    q.type === 'rating' ? `${a?.rating} — ${labelOf(a?.rating)}`
                    : q.type === 'text' ? a?.text
                    : (a?.selected_options || []).map((v) => {
                        const o = q.options?.find((x) => x.value === v);
                        return o ? (isUz ? o.label_uz : o.label_ru) : v;
                      }).join(', ');
                  return (
                    <button key={q.question_id}
                      onClick={() => { hapticFeedback('light'); setFromReview(true); setDir(1); setIdx(i); setStage('question'); }}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left"
                      style={{ borderTop: '1px solid var(--border-color)' }}>
                      <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-xs font-extrabold"
                        style={ok ? { background: GRAD, color: '#fff' } : { background: 'rgba(239,68,68,.15)', color: '#ef4444' }}>
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 block text-[13px]" style={{ color: 'var(--text-primary)' }}>{qTitle(q)}</span>
                        <span className="mt-0.5 block truncate text-xs font-bold" style={{ color: ok ? RED : '#ef4444' }}>
                          {ok ? value : t.missing}
                        </span>
                      </span>
                      <Pencil className="mt-1 h-4 w-4 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
                    </button>
                  );
                })}
              </div>
            );
          })}

          {missing.length > 0 && (
            <p className="text-center text-xs font-bold text-red-500">{t.missingN(missing.length)}</p>
          )}
          <motion.button whileTap={{ scale: 0.98 }} disabled={submitting} onClick={submit}
            className="flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-[15px] font-extrabold text-white"
            style={{ background: GRAD, opacity: submitting || missing.length ? 0.55 : 1, boxShadow: '0 12px 24px -12px rgba(227,6,19,.8)' }}>
            <Send className="h-4 w-4" /> {submitting ? '...' : t.submit}
          </motion.button>
          <p className="text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>{t.submitNote}</p>
        </main>
      </div>
    );
  }

  // ---------- 2) SAVOL (bittadan, suriladigan karta) ----------
  const q = questions[idx];
  if (!q) return null;
  const answer = getAnswer(q.question_id);
  const min = q.min_rating ?? 1;
  const max = q.max_rating ?? 7;
  const values = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const qDesc = isUz ? q.description_uz : q.description_ru;
  const isLast = idx >= total - 1;

  return (
    <div className="min-h-dvh pb-28">
      <PageHeader title={title} subtitle={`${idx + 1} / ${total}`} back right={saveBadge} />

      <main className="relative z-10 -mt-5 space-y-3 px-4">
        {progressCard}

        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={q.question_id}
            custom={dir}
            initial={{ opacity: 0, x: dir * 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -60 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.25}
            onDragEnd={onDragEnd}
            className="card touch-pan-y rounded-2xl p-5"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              {q.block ? (
                <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-mobiuz-600"
                  style={{ background: 'var(--red-soft)' }}>
                  <Layers className="h-3 w-3" /> {blockName(q.block)}
                </span>
              ) : <span />}
              <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>#{idx + 1}</span>
            </div>

            <h2 className="mb-1 text-[17px] font-extrabold leading-snug" style={{ color: 'var(--text-primary)' }}>
              {qTitle(q)}
            </h2>
            {qDesc && <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{qDesc}</p>}

            {q.type === 'rating' && (
              <div className="mt-5">
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))`, gap: 6 }}>
                  {values.map((v) => {
                    const active = answer?.rating === v;
                    return (
                      <motion.button key={v} whileTap={{ scale: 0.88 }} onClick={() => pickRating(q, v)}
                        className="h-12 rounded-xl text-[15px] font-extrabold"
                        style={{
                          color: active ? '#fff' : 'var(--text-primary)',
                          background: active ? GRAD : 'var(--bg-secondary)',
                          border: `1px solid ${active ? RED : 'var(--border-color)'}`,
                          boxShadow: active ? '0 8px 16px -8px rgba(227,6,19,.8)' : 'none',
                        }}>
                        {v}
                      </motion.button>
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-between gap-3 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  <span>{labelOf(min)}</span>
                  <span className="text-right">{labelOf(max)}</span>
                </div>
                <div className="mt-3 h-5 text-center text-[13px] font-bold text-mobiuz-600">
                  <AnimatePresence mode="wait">
                    {answer?.rating && (
                      <motion.span key={answer.rating} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                        {labelOf(answer.rating)}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}

            {q.type === 'text' && (
              <textarea
                value={answer?.text || ''}
                onChange={(e) => updateAnswer(q.question_id, { text: e.target.value })}
                placeholder={t.textPlaceholder}
                rows={5}
                maxLength={3000}
                className="mt-4 w-full resize-y rounded-xl p-3 text-sm outline-none"
                style={{ color: 'var(--text-primary)', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}
              />
            )}

            {(q.type === 'single' || q.type === 'multiple') && (
              <div className="mt-4 space-y-2">
                {(q.options || []).map((o) => {
                  const selected = answer?.selected_options?.includes(o.value) || false;
                  return (
                    <button key={o.value}
                      onClick={() => {
                        hapticFeedback('light');
                        const cur = answer?.selected_options || [];
                        const next = q.type === 'single' ? [o.value]
                          : selected ? cur.filter((v) => v !== o.value) : [...cur, o.value];
                        updateAnswer(q.question_id, { selected_options: next });
                      }}
                      className="flex w-full items-center gap-3 rounded-xl p-3 text-left"
                      style={{
                        background: selected ? 'var(--red-soft)' : 'var(--bg-secondary)',
                        border: `1px solid ${selected ? RED : 'var(--border-color)'}`,
                        color: 'var(--text-primary)',
                      }}>
                      <span className={`flex h-5 w-5 flex-shrink-0 items-center justify-center border-2 ${q.type === 'single' ? 'rounded-full' : 'rounded-md'}`}
                        style={{ borderColor: selected ? RED : 'var(--text-muted)', background: selected ? RED : 'transparent' }}>
                        {selected && <CheckCircle2 className="h-3.5 w-3.5 text-white" />}
                      </span>
                      <span className="text-sm">{isUz ? o.label_uz : o.label_ru}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <p className="text-center text-[10px]" style={{ color: 'var(--text-muted)' }}>{t.swipe}</p>

        <div className="flex gap-2">
          <button disabled={idx === 0} onClick={() => { hapticFeedback('light'); go(idx - 1); }}
            className="flex flex-1 items-center justify-center gap-1 rounded-xl py-3.5 text-sm font-bold"
            style={{ background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', opacity: idx === 0 ? 0.4 : 1 }}>
            <ChevronLeft className="h-4 w-4" /> {t.prev}
          </button>
          <button
            onClick={() => { hapticFeedback('light'); if (fromReview) openReview(); else go(idx + 1); }}
            className="flex flex-1 items-center justify-center gap-1 rounded-xl py-3.5 text-sm font-bold text-white"
            style={{ background: GRAD }}>
            {fromReview ? t.backToReview : isLast ? t.toReview : t.next}
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2">
          <button onClick={openReview}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-3 text-xs font-bold"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-secondary)' }}>
            <ListChecks className="h-4 w-4" /> {t.toReview}
          </button>
          <button onClick={saveAndExit}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-3 text-xs font-bold"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-secondary)' }}>
            <Save className="h-4 w-4" /> {t.saveExit}
          </button>
        </div>
      </main>
    </div>
  );
}