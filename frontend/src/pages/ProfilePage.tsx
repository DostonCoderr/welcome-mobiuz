import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Moon, Sun, Languages, LogOut, Briefcase, Building2, ChevronRight, Bell, HelpCircle,
  Star, ShieldCheck, CheckCircle2, RefreshCw, Copy, Lock, AtSign, Hash, Sparkles, Zap,
  Share2, Gift, Flag, Rocket, Trophy, CalendarDays, X, IdCard, Award, Settings2,
  BookOpenCheck, MessageCircleHeart, Globe, MoonStar, Repeat2, Medal,
  type LucideIcon,
} from 'lucide-react';
import { useTelegram } from '../hooks/useTelegram';
import { useThemeStore } from '../store/themeStore';
import PageHeader from '../components/layout/PageHeader';
import { getNotificationsForEmployee } from '../services/api';
import { showToast } from '../utils/toast';

const GRAD = 'linear-gradient(160deg, #f5222f 0%, #e30613 55%, #b00410 100%)';
const APP_VERSION = '1.2.0';
const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME as string | undefined;
const DAY = 86400000;

type Tab = 'card' | 'awards' | 'settings';

const CHANGELOG = {
  uz: ['Profil 3 bo‘limga ajratildi', 'Elektron xodim kartasi', 'Yutuqlar tizimi', 'Yangi shrift'],
  ru: ['Профиль разделён на 3 вкладки', 'Электронная карта сотрудника', 'Система достижений', 'Новый шрифт'],
};

// localStorage xavfsiz o'qish/yozish
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } },
};

// ---------- Kichik komponentlar ----------
function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={onClick}
      className="relative h-7 w-12 flex-shrink-0 rounded-full transition-colors"
      style={{ background: on ? '#e30613' : 'var(--border-color)' }}>
      <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 32 }}
        className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow"
        style={{ left: on ? 'calc(100% - 1.625rem)' : '0.125rem' }} />
    </button>
  );
}

function Row({ icon: Icon, title, hint, right, onClick, color = '#e30613' }: {
  icon: LucideIcon; title: string; hint?: string; right?: ReactNode; onClick?: () => void; color?: string;
}) {
  const body = (
    <>
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}18` }}>
          <Icon className="h-[18px] w-[18px]" style={{ color }} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>{title}</p>
          {hint && <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>{hint}</p>}
        </div>
      </div>
      {right ?? (onClick && <ChevronRight className="h-5 w-5 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />)}
    </>
  );
  return onClick
    ? <button onClick={onClick} className="flex w-full items-center justify-between gap-3 p-4 text-left active:opacity-70">{body}</button>
    : <div className="flex items-center justify-between gap-3 p-4">{body}</div>;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 px-1 text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>{title}</h3>
      <div className="card overflow-hidden [&>*+*]:border-t [&>*+*]:border-[color:var(--border-color)]">{children}</div>
    </section>
  );
}

export default function ProfilePage() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const { user, hapticFeedback } = useTelegram();
  const { theme, setTheme } = useThemeStore();
  const isUz = i18n.language === 'uz';
  const isDark = theme === 'dark';

  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('profileTab') as Tab) || 'card');
  const [flipped, setFlipped] = useState(false);
  const [notifications, setNotifications] = useState(() => ls.get('notifications') !== 'false');
  const [notif, setNotif] = useState({ total: 0, unread: 0 });
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [showNews, setShowNews] = useState(false);

  const employee = useMemo(() => {
    try { return JSON.parse(ls.get('employee') || 'null'); } catch { return null; }
  }, []);

  // Tanlangan tab sessiya davomida eslab qolinadi
  useEffect(() => { sessionStorage.setItem('profileTab', tab); }, [tab]);

  // Qorong'i rejimni sinab ko'rganini eslab qolish (yutuq uchun)
  useEffect(() => { if (isDark) ls.set('achv:night', '1'); }, [isDark]);

  useEffect(() => {
    getNotificationsForEmployee(employee)
      .then((list) => {
        const read: string[] = JSON.parse(ls.get('readNotifications') || '[]');
        setNotif({ total: list.length, unread: list.filter((n) => !read.includes(n._id)).length });
      })
      .catch(() => {});
  }, [employee]);

  useEffect(() => {
    if (!confirmLogout) return;
    const timer = setTimeout(() => setConfirmLogout(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmLogout]);

  // ---------- Ma'lumotlar ----------
  const name = user?.first_name || (isUz ? 'Xodim' : 'Сотрудник');
  const lastName = user?.last_name || '';
  const fullName = `${name} ${lastName}`.trim();
  const photo = (user as any)?.photo_url as string | undefined;
  const initials = `${name.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  const position = isUz ? employee?.position?.name_uz : employee?.position?.name_ru;
  const department = isUz ? employee?.department?.name_uz : employee?.department?.name_ru;

  const hireDate: Date | null = employee?.hire_date ? new Date(employee.hire_date) : null;
  const validHire = hireDate && !Number.isNaN(hireDate.getTime()) ? hireDate : null;
  const daysIn = validHire ? Math.max(1, Math.floor((Date.now() - validHire.getTime()) / DAY) + 1) : null;
  const fmtDate = (d: Date) => d.toLocaleDateString(isUz ? 'uz-UZ' : 'ru-RU', { day: '2-digit', month: 'long', year: 'numeric' });

  // ---------- Yutuqlar (faqat qurilmada hisoblanadi) ----------
  const faqVoted = Object.keys(JSON.parse(ls.get('faqVotes') || '{}')).length > 0;
  const achievements: { id: string; icon: LucideIcon; color: string; done: boolean; uz: string; ru: string; how_uz: string; how_ru: string }[] = [
    { id: 'welcome', icon: Flag, color: '#e30613', done: true, uz: 'Xush kelibsiz', ru: 'Добро пожаловать', how_uz: 'Ilovaga birinchi marta kirdingiz', how_ru: 'Вы впервые вошли в приложение' },
    { id: 'week', icon: Rocket, color: '#f59e0b', done: (daysIn ?? 0) >= 7, uz: '1 hafta', ru: '1 неделя', how_uz: 'Kompaniyada 7 kun', how_ru: '7 дней в компании' },
    { id: 'month', icon: Star, color: '#8b5cf6', done: (daysIn ?? 0) >= 30, uz: '1 oy', ru: '1 месяц', how_uz: 'Kompaniyada 30 kun', how_ru: '30 дней в компании' },
    { id: 'adapted', icon: Trophy, color: '#10b981', done: (daysIn ?? 0) >= 90, uz: 'Moslashdi', ru: 'Адаптирован', how_uz: 'Kompaniyada 90 kun', how_ru: '90 дней в компании' },
    { id: 'reader', icon: BookOpenCheck, color: '#3b82f6', done: notif.total > 0 && notif.unread === 0, uz: 'Kitobxon', ru: 'Читатель', how_uz: 'Barcha xabarlarni o‘qing', how_ru: 'Прочитайте все уведомления' },
    { id: 'helper', icon: MessageCircleHeart, color: '#ec4899', done: faqVoted, uz: 'Faol', ru: 'Активный', how_uz: 'Yordam markazida savolni baholang', how_ru: 'Оцените ответ в центре помощи' },
    { id: 'night', icon: MoonStar, color: '#6366f1', done: ls.get('achv:night') === '1', uz: 'Tungi qush', ru: 'Сова', how_uz: 'Tungi rejimni yoqing', how_ru: 'Включите тёмную тему' },
    { id: 'polyglot', icon: Globe, color: '#14b8a6', done: ls.get('achv:lang') === '1', uz: 'Poliglot', ru: 'Полиглот', how_uz: 'Ilova tilini almashtiring', how_ru: 'Смените язык приложения' },
  ];
  const doneCount = achievements.filter((a) => a.done).length;
  const level = doneCount >= 7 ? 3 : doneCount >= 4 ? 2 : 1;
  const levelName = isUz ? ['Yangi xodim', 'Jamoa a’zosi', 'Mobiuz faxri'][level - 1] : ['Новичок', 'Член команды', 'Гордость Mobiuz'][level - 1];

  // ---------- Amallar ----------
  const pickTab = (t: Tab) => { hapticFeedback('light'); setTab(t); };

  const setLang = (lng: 'uz' | 'ru') => {
    if ((lng === 'uz') === isUz) return;
    hapticFeedback('light');
    i18n.changeLanguage(lng);
    ls.set('language', lng);
    ls.set('achv:lang', '1');
    showToast.success(lng === 'uz' ? "Til o'zgartirildi" : 'Язык изменён');
  };

  const setMode = (mode: 'light' | 'dark') => {
    if (theme === mode) return;
    hapticFeedback('light');
    setTheme(mode);
  };

  const toggleNotifications = () => {
    hapticFeedback('light');
    const v = !notifications;
    setNotifications(v);
    ls.set('notifications', String(v));
    showToast.success(v ? (isUz ? 'Bildirishnomalar yoniq' : 'Уведомления включены') : (isUz ? "Bildirishnomalar o'chirildi" : 'Уведомления выключены'));
  };

  const refreshSession = () => {
    hapticFeedback('medium');
    sessionStorage.removeItem('web_session');
    showToast.success(isUz ? 'Ma’lumotlar yangilanmoqda…' : 'Обновление данных…');
    setTimeout(() => window.location.reload(), 400);
  };

  const copy = async (text: string) => {
    hapticFeedback('light');
    try {
      await navigator.clipboard.writeText(text);
      showToast.success(isUz ? 'Nusxalandi' : 'Скопировано');
    } catch { /* */ }
  };

  const shareApp = () => {
    if (!BOT_USERNAME) return;
    hapticFeedback('light');
    const text = isUz ? 'Mobiuz Welcome Book — yangi xodimlar uchun qo‘llanma' : 'Mobiuz Welcome Book — гид для новых сотрудников';
    const link = `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/${BOT_USERNAME}`)}&text=${encodeURIComponent(text)}`;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(link);
    else window.open(link, '_blank');
  };

  const logout = () => {
    hapticFeedback('medium');
    if (!confirmLogout) { setConfirmLogout(true); return; }
    localStorage.removeItem('employee');
    sessionStorage.removeItem('web_session');
    showToast.logoutSuccess();
    setTimeout(() => navigate('/auth', { replace: true }), 500);
  };

  const go = (path: string) => { hapticFeedback('light'); navigate(path); };

  const TABS: { id: Tab; icon: LucideIcon; uz: string; ru: string; badge?: number }[] = [
    { id: 'card', icon: IdCard, uz: 'Karta', ru: 'Карта' },
    { id: 'awards', icon: Award, uz: 'Yutuqlar', ru: 'Награды', badge: doneCount },
    { id: 'settings', icon: Settings2, uz: 'Sozlamalar', ru: 'Настройки' },
  ];

  return (
    <div className="min-h-dvh pb-32">
      <PageHeader title={isUz ? 'Profil' : 'Профиль'} subtitle={levelName} />

      <div className="relative z-10 -mt-5 space-y-4 px-4">
        {/* ================= KICHIK SARLAVHA KARTASI ================= */}
        <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          className="card flex items-center gap-3 p-3.5">
          {photo ? (
            <img src={photo} alt={name} className="h-14 w-14 flex-shrink-0 rounded-2xl object-cover" />
          ) : (
            <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl text-[20px] font-extrabold text-white"
              style={{ background: GRAD }}>{initials}</div>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-display truncate text-[16px] font-bold" style={{ color: 'var(--text-primary)' }}>{fullName}</p>
            <p className="truncate text-[12px]" style={{ color: 'var(--text-secondary)' }}>{position || (isUz ? 'Xodim' : 'Сотрудник')}</p>
            {/* Daraja chizig'i */}
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: 'var(--border-color)' }}>
                <motion.div className="h-full rounded-full" style={{ background: GRAD }}
                  initial={{ width: 0 }} animate={{ width: `${(doneCount / achievements.length) * 100}%` }} transition={{ duration: 0.8 }} />
              </div>
              <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>Lv.{level}</span>
            </div>
          </div>
          <button onClick={() => go('/notifications')} className="relative flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl"
            style={{ background: 'var(--red-soft)' }} aria-label="Notifications">
            <Bell className="h-5 w-5 text-mobiuz-600" />
            {notif.unread > 0 && (
              <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                style={{ background: '#e30613' }}>{notif.unread > 99 ? '99+' : notif.unread}</span>
            )}
          </button>
        </motion.div>

        {/* ================= TABLAR ================= */}
        <div className="card flex gap-1 rounded-2xl p-1">
          {TABS.map(({ id, icon: Icon, uz, ru, badge }) => {
            const active = tab === id;
            return (
              <button key={id} onClick={() => pickTab(id)}
                className="relative flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-[12px] font-bold"
                style={{ color: active ? '#fff' : 'var(--text-secondary)' }}>
                {active && (
                  <motion.span layoutId="profile-tab" className="absolute inset-0 rounded-xl" style={{ background: GRAD }}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
                )}
                <Icon className="relative h-4 w-4" />
                <span className="relative">{isUz ? uz : ru}</span>
                {badge !== undefined && (
                  <span className="relative rounded-full px-1.5 text-[10px]"
                    style={{ background: active ? 'rgba(255,255,255,.25)' : 'var(--bg-secondary)' }}>
                    {badge}/{achievements.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {/* =================================================
              1) XODIM KARTASI
          ================================================= */}
          {tab === 'card' && (
            <motion.div key="card" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
              className="space-y-4">
              {/* Aylanadigan elektron karta */}
              <div style={{ perspective: 1200 }}>
                <motion.button
                  onClick={() => { hapticFeedback('light'); setFlipped((f) => !f); }}
                  animate={{ rotateY: flipped ? 180 : 0 }}
                  transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
                  className="relative block h-[200px] w-full text-left"
                  style={{ transformStyle: 'preserve-3d' }}
                  aria-label="Flip card"
                >
                  {/* Old tomoni */}
                  <div className="absolute inset-0 overflow-hidden rounded-[22px] p-5 text-white"
                    style={{ background: GRAD, backfaceVisibility: 'hidden', boxShadow: '0 20px 40px -20px rgba(227,6,19,.9)' }}>
                    <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/15 blur-2xl" />
                    <div className="pointer-events-none absolute -bottom-20 left-10 h-40 w-40 rounded-full bg-black/20 blur-2xl" />
                    <div className="relative flex h-full flex-col">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white">
                            <Zap className="h-4 w-4 text-mobiuz-600" fill="currentColor" />
                          </div>
                          <span className="font-display text-[13px] font-bold tracking-wide">MOBIUZ</span>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold backdrop-blur-md">
                          <ShieldCheck className="h-3 w-3" /> {isUz ? 'Tasdiqlangan' : 'Подтверждён'}
                        </span>
                      </div>
                      <div className="mt-auto flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/70">{isUz ? 'Xodim' : 'Сотрудник'}</p>
                          <p className="font-display mt-1 truncate text-[20px] font-bold leading-tight">{fullName}</p>
                          <p className="mt-1 truncate text-[12px] text-white/85">{position || '—'}</p>
                        </div>
                        {photo ? (
                          <img src={photo} alt="" className="h-14 w-14 flex-shrink-0 rounded-2xl border-2 border-white/40 object-cover" />
                        ) : (
                          <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl border-2 border-white/40 bg-white/15 text-[20px] font-extrabold">
                            {initials}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Orqa tomoni */}
                  <div className="absolute inset-0 overflow-hidden rounded-[22px] p-5"
                    style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                    <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: GRAD }} />
                    <div className="space-y-2.5 pt-1">
                      {[
                        [Building2, isUz ? 'Bo‘lim' : 'Отдел', department || '—'],
                        [Briefcase, isUz ? 'Lavozim' : 'Должность', position || '—'],
                        [CalendarDays, isUz ? 'Ishga kirgan' : 'Дата приёма', validHire ? fmtDate(validHire) : '—'],
                        [Hash, 'Telegram ID', user?.id ? String(user.id) : '—'],
                      ].map(([Icon, label, value]: any) => (
                        <div key={label} className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                            <Icon className="h-3.5 w-3.5 text-mobiuz-600" /> {label}
                          </span>
                          <span className="truncate text-right text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.button>
                <p className="mt-2 flex items-center justify-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <Repeat2 className="h-3 w-3" /> {isUz ? 'Kartani aylantirish uchun bosing' : 'Нажмите, чтобы перевернуть'}
                </p>
              </div>

              {/* Kompaniyadagi vaqt */}
              {daysIn && (
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    [daysIn, isUz ? 'kun' : 'дней'],
                    [Math.floor(daysIn / 7), isUz ? 'hafta' : 'недель'],
                    [Math.floor(daysIn / 30), isUz ? 'oy' : 'месяцев'],
                  ].map(([v, l]) => (
                    <div key={String(l)} className="card p-3 text-center">
                      <div className="font-display text-[22px] font-bold leading-none" style={{ color: 'var(--text-primary)' }}>{v}</div>
                      <div className="mt-1 text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>{l}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Telegram ma'lumotlari */}
              <Group title="Telegram">
                {user?.username && (
                  <Row icon={AtSign} title={`@${user.username}`} hint={isUz ? 'Nusxalash uchun bosing' : 'Нажмите, чтобы скопировать'}
                    right={<Copy className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />} onClick={() => copy(`@${user.username}`)} />
                )}
                {user?.id && (
                  <Row icon={Hash} title={String(user.id)} hint="Telegram ID"
                    right={<Copy className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />} onClick={() => copy(String(user.id))} />
                )}
              </Group>

              <Group title={isUz ? 'Yordam' : 'Помощь'}>
                <Row icon={HelpCircle} color="#8b5cf6" title={isUz ? 'Yordam markazi' : 'Центр помощи'}
                  hint={isUz ? 'Savollar va kontaktlar' : 'Вопросы и контакты'} onClick={() => go('/help')} />
                <Row icon={Star} color="#f59e0b" title={isUz ? 'Fikr qoldirish' : 'Оставить отзыв'}
                  hint={isUz ? 'Ilovani yaxshilashga yordam bering' : 'Помогите улучшить приложение'} onClick={() => go('/feedback')} />
              </Group>
            </motion.div>
          )}

          {/* =================================================
              2) YUTUQLAR
          ================================================= */}
          {tab === 'awards' && (
            <motion.div key="awards" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
              className="space-y-4">
              <div className="card relative overflow-hidden p-5 text-center">
                <div className="pointer-events-none absolute -top-16 left-1/2 h-40 w-40 -translate-x-1/2 rounded-full opacity-20 blur-2xl" style={{ background: GRAD }} />
                <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 14 }}
                  className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-white" style={{ background: GRAD }}>
                  <Medal className="h-8 w-8" />
                </motion.div>
                <p className="relative mt-3 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {isUz ? 'Daraja' : 'Уровень'} {level}
                </p>
                <p className="font-display relative text-[20px] font-bold" style={{ color: 'var(--text-primary)' }}>{levelName}</p>
                <p className="relative mt-1 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  {doneCount} / {achievements.length} {isUz ? 'yutuq ochildi' : 'достижений открыто'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {achievements.map((a, i) => {
                  const Icon = a.icon;
                  return (
                    <motion.button key={a.id}
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                      onClick={() => {
                        hapticFeedback('light');
                        showToast.success(a.done ? (isUz ? a.how_uz : a.how_ru) + ' ✓' : (isUz ? `Ochish uchun: ${a.how_uz}` : `Чтобы открыть: ${a.how_ru}`));
                      }}
                      className="card press relative flex flex-col items-center p-4 text-center"
                      style={{ opacity: a.done ? 1 : 0.55 }}>
                      {!a.done && <Lock className="absolute right-2.5 top-2.5 h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />}
                      <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl"
                        style={a.done
                          ? { background: a.color, color: '#fff', boxShadow: `0 8px 16px -8px ${a.color}` }
                          : { background: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>
                        <Icon className="h-6 w-6" />
                      </div>
                      <p className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>{isUz ? a.uz : a.ru}</p>
                      <p className="mt-0.5 line-clamp-2 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>{isUz ? a.how_uz : a.how_ru}</p>
                    </motion.button>
                  );
                })}
              </div>

              <p className="px-2 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isUz ? 'Yutuqlar shu qurilmada hisoblanadi.' : 'Достижения считаются на этом устройстве.'}
              </p>
            </motion.div>
          )}

          {/* =================================================
              3) SOZLAMALAR
          ================================================= */}
          {tab === 'settings' && (
            <motion.div key="settings" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
              className="space-y-4">
              <Group title={isUz ? "Ko'rinish" : 'Оформление'}>
                <div className="p-4">
                  <div className="mb-3 flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: 'var(--red-soft)' }}>
                      {isDark ? <Moon className="h-[18px] w-[18px] text-mobiuz-600" /> : <Sun className="h-[18px] w-[18px] text-mobiuz-600" />}
                    </div>
                    <span className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>{isUz ? 'Mavzu' : 'Тема'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['light', 'dark'] as const).map((mode) => {
                      const active = theme === mode;
                      const dark = mode === 'dark';
                      return (
                        <button key={mode} onClick={() => setMode(mode)} className="relative rounded-2xl p-2 transition"
                          style={{ border: `2px solid ${active ? '#e30613' : 'var(--border-color)'}` }}>
                          <div className="h-16 overflow-hidden rounded-xl" style={{ background: dark ? '#0e1014' : '#f4f5f7' }}>
                            <div className="h-5" style={{ background: GRAD }} />
                            <div className="mx-2 mt-1.5 h-2.5 rounded" style={{ background: dark ? '#1c1f26' : '#fff' }} />
                            <div className="mx-2 mt-1 h-2.5 w-2/3 rounded" style={{ background: dark ? '#1c1f26' : '#fff' }} />
                          </div>
                          <div className="mt-1.5 flex items-center justify-center gap-1 text-[12px] font-bold"
                            style={{ color: active ? '#e30613' : 'var(--text-secondary)' }}>
                            {dark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                            {dark ? (isUz ? 'Tungi' : 'Тёмная') : (isUz ? 'Kunduzgi' : 'Светлая')}
                          </div>
                          {active && (
                            <motion.span layoutId="theme-check"
                              className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white"
                              style={{ background: '#e30613' }}>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </motion.span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <Row icon={Languages} title={isUz ? 'Til' : 'Язык'} hint={isUz ? "O'zbekcha" : 'Русский'}
                  right={
                    <div className="relative flex flex-shrink-0 rounded-full p-1" style={{ background: 'var(--bg-secondary)' }}>
                      {(['uz', 'ru'] as const).map((lng) => {
                        const active = (lng === 'uz') === isUz;
                        return (
                          <button key={lng} onClick={() => setLang(lng)} className="relative rounded-full px-3.5 py-1 text-[12px] font-bold"
                            style={{ color: active ? '#fff' : 'var(--text-secondary)' }}>
                            {active && (
                              <motion.span layoutId="lang-pill" className="absolute inset-0 rounded-full" style={{ background: GRAD }}
                                transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
                            )}
                            <span className="relative">{lng.toUpperCase()}</span>
                          </button>
                        );
                      })}
                    </div>
                  } />
              </Group>

              <Group title={isUz ? 'Sozlamalar' : 'Настройки'}>
                <Row icon={Bell} title={isUz ? 'Bildirishnomalar' : 'Уведомления'}
                  hint={notifications ? (isUz ? 'Yoniq' : 'Включены') : (isUz ? "O'chirilgan" : 'Выключены')}
                  right={<Toggle on={notifications} onClick={toggleNotifications} label="notifications" />} />
                <Row icon={RefreshCw} color="#3b82f6" title={isUz ? "Ma'lumotlarni yangilash" : 'Обновить данные'}
                  hint={isUz ? 'Sessiyani qayta yuklash' : 'Перезагрузить сессию'} onClick={refreshSession} />
              </Group>

              <Group title={isUz ? 'Ilova' : 'Приложение'}>
                <Row icon={Gift} color="#ec4899" title={isUz ? 'Nima yangi?' : 'Что нового?'} hint={`v${APP_VERSION}`}
                  right={
                    <span className="flex items-center gap-1.5">
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white" style={{ background: '#ec4899' }}>NEW</span>
                      <ChevronRight className="h-5 w-5" style={{ color: 'var(--text-muted)' }} />
                    </span>
                  }
                  onClick={() => { hapticFeedback('light'); setShowNews(true); }} />
                {BOT_USERNAME && (
                  <Row icon={Share2} color="#10b981" title={isUz ? 'Hamkasbga ulashish' : 'Поделиться с коллегой'}
                    hint={`@${BOT_USERNAME}`} onClick={shareApp} />
                )}
              </Group>

              <div className="flex items-start gap-2.5 rounded-2xl px-3 py-3"
                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                <Lock className="mt-0.5 h-4 w-4 flex-shrink-0 text-mobiuz-600" />
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {isUz
                    ? "Shaxsiy ma'lumotlaringiz (pasport, tug'ilgan sana) ilovada saqlanmaydi va ko'rsatilmaydi. Kirish Telegram orqali himoyalangan."
                    : 'Личные данные (паспорт, дата рождения) не хранятся и не отображаются в приложении. Вход защищён через Telegram.'}
                </p>
              </div>

              <motion.button onClick={logout} whileTap={{ scale: 0.98 }}
                className="card press flex w-full items-center justify-center gap-2 p-4 text-[14px] font-bold"
                style={confirmLogout ? { background: '#e30613', color: '#fff' } : { color: '#e30613' }}>
                <LogOut className="h-[18px] w-[18px]" />
                <AnimatePresence mode="wait">
                  <motion.span key={String(confirmLogout)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    {confirmLogout ? (isUz ? 'Tasdiqlash uchun yana bosing' : 'Нажмите ещё раз для выхода') : (isUz ? 'Chiqish' : 'Выйти')}
                  </motion.span>
                </AnimatePresence>
              </motion.button>

              <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <Sparkles className="h-3 w-3" /> Mobiuz Welcome Book · v{APP_VERSION}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ================= "NIMA YANGI" OYNASI ================= */}
      <AnimatePresence>
        {showNews && (
          <>
            <motion.div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px]"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowNews(false)} />
            <motion.div
              className="fixed inset-x-0 bottom-0 z-[61] mx-auto max-w-md rounded-t-[28px] p-5"
              style={{ background: 'var(--bg-card)', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => { if (info.offset.y > 80) setShowNews(false); }}
            >
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full" style={{ background: 'var(--border-color)' }} />
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl text-white" style={{ background: GRAD }}>
                    <Gift className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-[17px] font-bold" style={{ color: 'var(--text-primary)' }}>{isUz ? 'Nima yangi?' : 'Что нового?'}</h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>v{APP_VERSION}</p>
                  </div>
                </div>
                <button onClick={() => setShowNews(false)} className="flex h-9 w-9 items-center justify-center rounded-full"
                  style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)' }} aria-label="Close">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ul className="space-y-2.5">
                {CHANGELOG[isUz ? 'uz' : 'ru'].map((line, i) => (
                  <motion.li key={line} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }}
                    className="flex items-start gap-2.5 rounded-xl p-3" style={{ background: 'var(--bg-secondary)' }}>
                    <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-mobiuz-600" />
                    <span className="text-[13px]" style={{ color: 'var(--text-primary)' }}>{line}</span>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}