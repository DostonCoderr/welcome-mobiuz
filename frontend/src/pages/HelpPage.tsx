import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HelpCircle, ChevronDown, Phone, Mail, MessageSquare, Send, Headphones, Briefcase,
  Shield, Search, X, Copy, Clock, Wallet, TrendingUp, ClipboardList, LifeBuoy,
  ThumbsUp, ThumbsDown, type LucideIcon,
} from 'lucide-react';
import { useTelegram } from '../hooks/useTelegram';
import PageHeader from '../components/layout/PageHeader';
import { showToast } from '../utils/toast';

const GRAD = 'linear-gradient(160deg, #f5222f 0%, #e30613 55%, #b00410 100%)';

type Cat = 'all' | 'work' | 'money' | 'career' | 'survey';

interface FAQItem {
  cat: Exclude<Cat, 'all'>;
  q_uz: string; q_ru: string;
  a_uz: string; a_ru: string;
}

const CATS: { id: Cat; icon: LucideIcon; uz: string; ru: string }[] = [
  { id: 'all', icon: HelpCircle, uz: 'Hammasi', ru: 'Все' },
  { id: 'work', icon: Clock, uz: 'Ish tartibi', ru: 'Работа' },
  { id: 'money', icon: Wallet, uz: 'Moliya', ru: 'Финансы' },
  { id: 'career', icon: TrendingUp, uz: 'Karyera', ru: 'Карьера' },
  { id: 'survey', icon: ClipboardList, uz: "So'rovnoma", ru: 'Опрос' },
];

const faqs: FAQItem[] = [
  { cat: 'work', q_uz: 'Ish vaqti qanday?', q_ru: 'Какое рабочее время?',
    a_uz: 'Dushanbadan jumagacha, 9:00 - 18:00. Tushlik 13:00 - 14:00.',
    a_ru: 'С понедельника по пятницу, 9:00 - 18:00. Обед 13:00 - 14:00.' },
  { cat: 'work', q_uz: "Ta'til qancha kun?", q_ru: 'Сколько дней отпуска?',
    a_uz: "Yillik ta'til — 15 ish kuni. Qo'shimcha — 3 kun.",
    a_ru: 'Ежегодный отпуск — 15 рабочих дней. Дополнительный — 3 дня.' },
  { cat: 'work', q_uz: 'Kasallik varaqasi qanday olinadi?', q_ru: 'Как получить больничный?',
    a_uz: "Tibbiy sug'urta mavjud. HR bo'limiga xabar bering.",
    a_ru: 'Есть медицинская страховка. Сообщите в HR-отдел.' },
  { cat: 'work', q_uz: 'Uydan ishlash mumkinmi?', q_ru: 'Можно работать из дома?',
    a_uz: "Bo'lim boshlig'i bilan kelishilgan holda.",
    a_ru: 'По согласованию с руководителем отдела.' },
  { cat: 'money', q_uz: "Oylik qanday to'lanadi?", q_ru: 'Как выплачивается зарплата?',
    a_uz: 'Har oyning 5-sanasi, bank kartasiga.',
    a_ru: '5-го числа каждого месяца на банковскую карту.' },
  { cat: 'career', q_uz: "Karyera o'sishi bormi?", q_ru: 'Есть карьерный рост?',
    a_uz: 'Ha, yillik baholash asosida.',
    a_ru: 'Да, на основе ежегодной оценки.' },
  { cat: 'survey', q_uz: "Moslashuv so'rovnomasi nima uchun kerak?", q_ru: 'Зачем нужен опрос по адаптации?',
    a_uz: "So'rovnoma moslashuvingizni baholash va qiyinchiliklarni o'z vaqtida aniqlash uchun o'tkaziladi. 35 ta fikrni 1 dan 7 gacha baholaysiz.",
    a_ru: 'Опрос помогает оценить вашу адаптацию и вовремя выявить трудности. Нужно оценить 35 утверждений по шкале от 1 до 7.' },
  { cat: 'survey', q_uz: 'Javoblarimni kim ko‘radi?', q_ru: 'Кто видит мои ответы?',
    a_uz: "Javoblaringizni faqat vakolatli HR xodimlari ko'ra oladi. Ular moslashuv jarayonini yaxshilash uchun ishlatiladi.",
    a_ru: 'Ваши ответы видят только уполномоченные сотрудники HR. Они используются для улучшения адаптации.' },
  { cat: 'survey', q_uz: "So'rovnomani to'xtatib, keyin davom ettirsam bo'ladimi?", q_ru: 'Можно прерваться и продолжить позже?',
    a_uz: "Ha. Javoblar avtomatik saqlanadi. Yakuniy yuborishdan oldin istalgan javobni o'zgartirishingiz mumkin.",
    a_ru: 'Да. Ответы сохраняются автоматически. До отправки любой ответ можно изменить.' },
];

const contacts = [
  { icon: Briefcase, title_uz: "HR bo'limi", title_ru: 'HR-отдел', hint_uz: 'Ishga qabul, hujjatlar, ta’til', hint_ru: 'Приём, документы, отпуск',
    phone: '+998 XX XXX XX XX', email: 'hr@mobiuz.uz', telegram: '@mobiuz_hr', color: '#e30613' },
  { icon: Headphones, title_uz: "IT qo'llab-quvvatlash", title_ru: 'IT-поддержка', hint_uz: 'Kompyuter, dasturlar, kirish', hint_ru: 'Компьютер, программы, доступ',
    phone: '+998 XX XXX XX XX', email: 'it@mobiuz.uz', telegram: '@mobiuz_it', color: '#3b82f6' },
  { icon: Shield, title_uz: 'Xavfsizlik xizmati', title_ru: 'Служба безопасности', hint_uz: 'Propusk, shubhali xabarlar', hint_ru: 'Пропуск, подозрительные письма',
    phone: '+998 XX XXX XX XX', email: 'security@mobiuz.uz', telegram: '@mobiuz_security', color: '#10b981' },
];

export default function HelpPage() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const { hapticFeedback, openLink } = useTelegram();
  const isUz = i18n.language === 'uz';

  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<Cat>('all');
  const [votes, setVotes] = useState<Record<number, 'up' | 'down'>>(() => {
    try { return JSON.parse(localStorage.getItem('faqVotes') || '{}'); } catch { return {}; }
  });

  const q = query.trim().toLowerCase();
  const list = useMemo(
    () => faqs
      .map((f, i) => ({ ...f, i }))
      .filter((f) => cat === 'all' || f.cat === cat)
      .filter((f) => !q || [f.q_uz, f.q_ru, f.a_uz, f.a_ru].join(' ').toLowerCase().includes(q)),
    [cat, q],
  );

  const toggleFaq = (i: number) => {
    hapticFeedback('light');
    setOpenIndex(openIndex === i ? null : i);
  };

  const vote = (i: number, v: 'up' | 'down') => {
    hapticFeedback('light');
    const next = { ...votes, [i]: v };
    setVotes(next);
    try { localStorage.setItem('faqVotes', JSON.stringify(next)); } catch { /* */ }
    showToast.success(isUz ? 'Rahmat!' : 'Спасибо!');
  };

  const copy = async (text: string) => {
    hapticFeedback('light');
    try {
      await navigator.clipboard.writeText(text);
      showToast.success(isUz ? 'Nusxalandi' : 'Скопировано');
    } catch { /* */ }
  };

  const highlight = (text: string) => {
    if (!q) return text;
    const i = text.toLowerCase().indexOf(q);
    if (i < 0) return text;
    return (
      <>
        {text.slice(0, i)}
        <mark className="rounded px-0.5" style={{ background: 'var(--red-soft)', color: '#e30613' }}>{text.slice(i, i + q.length)}</mark>
        {text.slice(i + q.length)}
      </>
    );
  };

  return (
    <div className="min-h-dvh pb-32">
      <PageHeader
        title={isUz ? 'Yordam markazi' : 'Центр помощи'}
        subtitle={isUz ? 'Savollar va kontaktlar' : 'Вопросы и контакты'}
        back
      />

      <motion.main
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 -mt-5 space-y-4 px-4"
      >
        {/* ================= QIDIRUV ================= */}
        <div className="card flex h-12 items-center gap-2.5 px-4" style={{ borderRadius: 16 }}>
          <Search className="h-[18px] w-[18px] flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpenIndex(null); }}
            placeholder={isUz ? 'Savol qidirish...' : 'Поиск по вопросам...'}
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {query && (
            <button onClick={() => setQuery('')} className="flex h-7 w-7 items-center justify-center rounded-full"
              style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)' }} aria-label="Clear">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* ================= TEZKOR ALOQA ================= */}
        {!q && (
          <div className="relative overflow-hidden rounded-2xl p-4 text-white" style={{ background: GRAD, boxShadow: '0 16px 32px -16px rgba(227,6,19,.9)' }}>
            <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/15 blur-xl" />
            <div className="relative flex items-center gap-3">
              <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-white/20">
                <LifeBuoy className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-extrabold">{isUz ? 'Javob topmadingizmi?' : 'Не нашли ответ?'}</p>
                <p className="text-[12px] text-white/85">{isUz ? 'HR bilan Telegramda bog‘laning' : 'Напишите HR в Telegram'}</p>
              </div>
              <button
                onClick={() => { hapticFeedback('medium'); openLink(`https://t.me/${contacts[0].telegram.replace('@', '')}`); }}
                className="flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-bold text-[#e30613]"
              >
                <Send className="h-4 w-4" /> {isUz ? 'Yozish' : 'Написать'}
              </button>
            </div>
          </div>
        )}

        {/* ================= KATEGORIYALAR ================= */}
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 scrollbar-hide">
          {CATS.map(({ id, icon: Icon, uz, ru }) => {
            const active = cat === id;
            const n = id === 'all' ? faqs.length : faqs.filter((f) => f.cat === id).length;
            return (
              <button key={id}
                onClick={() => { hapticFeedback('light'); setCat(id); setOpenIndex(null); }}
                className="flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold transition"
                style={{
                  background: active ? GRAD : 'var(--bg-card)',
                  color: active ? '#fff' : 'var(--text-secondary)',
                  boxShadow: active ? '0 6px 14px -8px rgba(227,6,19,.8)' : 'none',
                }}>
                <Icon className="h-3.5 w-3.5" /> {isUz ? uz : ru}
                <span className="opacity-70">{n}</span>
              </button>
            );
          })}
        </div>

        {/* ================= FAQ ================= */}
        <section>
          <h3 className="mb-2 flex items-center gap-2 px-1 text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <HelpCircle className="h-3.5 w-3.5" />
            {isUz ? "Ko'p so'raladigan savollar" : 'Частые вопросы'}
          </h3>

          {list.length === 0 ? (
            <div className="card p-8 text-center">
              <Search className="mx-auto mb-2 h-9 w-9" style={{ color: 'var(--text-muted)' }} />
              <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                {isUz ? 'Hech narsa topilmadi' : 'Ничего не найдено'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {list.map((faq, n) => {
                const isOpen = openIndex === faq.i;
                const question = isUz ? faq.q_uz : faq.q_ru;
                const answer = isUz ? faq.a_uz : faq.a_ru;
                const v = votes[faq.i];

                return (
                  <motion.div key={faq.i}
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: Math.min(n, 8) * 0.03 }}
                    className="card overflow-hidden"
                    style={isOpen ? { boxShadow: '0 0 0 1.5px #e30613' } : undefined}>
                    <button onClick={() => toggleFaq(faq.i)} className="flex w-full items-center justify-between gap-3 p-3.5 text-left">
                      <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold"
                        style={isOpen ? { background: GRAD, color: '#fff' } : { background: 'var(--red-soft)', color: '#e30613' }}>
                        {n + 1}
                      </span>
                      <span className="flex-1 text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>{highlight(question)}</span>
                      <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
                        <ChevronDown className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
                      </motion.div>
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="px-3.5 pb-3.5 pt-3 text-[12.5px] leading-relaxed"
                            style={{ color: 'var(--text-secondary)', borderTop: '1px solid var(--border-color)' }}>
                            {highlight(answer)}
                            <div className="mt-3 flex items-center gap-2">
                              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {isUz ? 'Foydali bo‘ldimi?' : 'Было полезно?'}
                              </span>
                              {(['up', 'down'] as const).map((k) => {
                                const Icon = k === 'up' ? ThumbsUp : ThumbsDown;
                                const active = v === k;
                                return (
                                  <button key={k} onClick={() => vote(faq.i, k)}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg transition"
                                    style={{
                                      background: active ? (k === 'up' ? 'rgba(16,185,129,.15)' : 'rgba(239,68,68,.15)') : 'var(--bg-secondary)',
                                      color: active ? (k === 'up' ? '#10b981' : '#ef4444') : 'var(--text-muted)',
                                    }}>
                                    <Icon className="h-3.5 w-3.5" />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {/* ================= KONTAKTLAR ================= */}
        {!q && (
          <section>
            <h3 className="mb-2 flex items-center gap-2 px-1 text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <Phone className="h-3.5 w-3.5" />
              {isUz ? 'Kontaktlar' : 'Контакты'}
            </h3>

            <div className="space-y-2">
              {contacts.map((c, i) => {
                const Icon = c.icon;
                const actions = [
                  { icon: Phone, label: isUz ? "Qo'ng'iroq" : 'Позвонить', run: () => openLink(`tel:${c.phone.replace(/\s/g, '')}`) },
                  { icon: Mail, label: 'Email', run: () => openLink(`mailto:${c.email}`) },
                  { icon: MessageSquare, label: 'Telegram', run: () => openLink(`https://t.me/${c.telegram.replace('@', '')}`) },
                ];
                return (
                  <motion.div key={i}
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: i * 0.05 }}
                    className="card relative overflow-hidden p-3.5">
                    <span className="pointer-events-none absolute inset-y-0 left-0 w-1" style={{ background: c.color }} />
                    <div className="mb-3 flex items-center gap-3">
                      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl" style={{ background: `${c.color}18` }}>
                        <Icon className="h-5 w-5" style={{ color: c.color }} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-[14px] font-bold" style={{ color: 'var(--text-primary)' }}>{isUz ? c.title_uz : c.title_ru}</h4>
                        <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>{isUz ? c.hint_uz : c.hint_ru}</p>
                      </div>
                      <button onClick={() => copy(c.email)} aria-label="Copy"
                        className="flex h-8 w-8 items-center justify-center rounded-lg"
                        style={{ background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {actions.map(({ icon: AIcon, label, run }) => (
                        <button key={label}
                          onClick={() => { hapticFeedback('light'); run(); }}
                          className="flex flex-col items-center gap-1 rounded-xl py-2.5 active:opacity-70"
                          style={{ background: 'var(--bg-secondary)' }}>
                          <AIcon className="h-4 w-4" style={{ color: c.color }} />
                          <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>{label}</span>
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 truncate text-center text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {c.phone} · {c.email} · {c.telegram}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}

        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={() => { hapticFeedback('medium'); navigate('/feedback'); }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-[14px] font-extrabold text-white"
          style={{ background: GRAD, boxShadow: '0 12px 24px -12px rgba(227,6,19,.8)' }}
        >
          <Send className="h-[18px] w-[18px]" />
          {isUz ? 'Fikr qoldirish' : 'Оставить отзыв'}
        </motion.button>
      </motion.main>
    </div>
  );
}