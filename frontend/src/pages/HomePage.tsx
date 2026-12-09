import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronRight, FileText, Building2, Calendar, Users, Gift, Target,
  Phone, HelpCircle, Home, Zap, Search, Snowflake, Briefcase, Star, ClipboardList,
  X, Newspaper, MessageSquare, Bell, CheckCircle2, Layers, Sparkles,
  type LucideIcon,
} from 'lucide-react';
import {
  getSectionsForEmployee,
  getBanners,
  type Section,
  type Banner,
  type Employee,
} from '../services/api';
import { useTelegram } from '../hooks/useTelegram';
import { usePendingSurveys } from '../hooks/usePendingSurveys';
import ThemeToggle from '../components/ui/ThemeToggle';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';
import Snowfall from '../components/ui/Snowfall';
import SnowDrift from '../components/ui/SnowDrift';
import AdaptationHomeCard from '../components/home/AdaptationHomeCard';
import { blocksToText } from '../utils/blocks';
import { getMediaUrl } from '../utils/media';

const GRAD = 'linear-gradient(160deg, #f5222f 0%, #e30613 55%, #b00410 100%)';

const iconMap: Record<string, LucideIcon> = {
  home: Home, info: Building2, calendar: Calendar, users: Users,
  gift: Gift, target: Target, phone: Phone, 'help-circle': HelpCircle,
  default: FileText,
};

type Tab = 'all' | 'mine';

// Kun vaqtiga qarab salomlashish
const greetingOf = (isUz: boolean) => {
  const h = new Date().getHours();
  if (h < 5) return isUz ? 'Xayrli tun' : 'Доброй ночи';
  if (h < 12) return isUz ? 'Xayrli tong' : 'Доброе утро';
  if (h < 18) return isUz ? 'Xayrli kun' : 'Добрый день';
  return isUz ? 'Xayrli kech' : 'Добрый вечер';
};

export default function HomePage() {
  const { t, i18n } = useTranslation();
  const { user, hapticFeedback } = useTelegram();
  const navigate = useNavigate();
  const { pending, surveys } = usePendingSurveys();

  const [sections, setSections] = useState<Section[]>([]);
  const [privateSections, setPrivateSections] = useState<Section[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [bannerIdx, setBannerIdx] = useState(0);

  const isUz = i18n.language === 'uz';

  const employee: Employee | null = useMemo(() => {
    try {
      const str = localStorage.getItem('employee');
      return str ? JSON.parse(str) : null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const [sectionsData, bannersData] = await Promise.all([
          getSectionsForEmployee(employee),
          getBanners(),
        ]);
        setSections(sectionsData.public);
        setPrivateSections(sectionsData.private);
        setBanners(bannersData);
      } catch (e) {
        console.error('Load error:', e);
      } finally {
        setLoading(false);
      }
    })();
  }, [employee]);

  // ---------- Qidiruv (ikkala ro'yxat bo'yicha) ----------
  const match = (s: Section, q: string) => {
    const title = isUz ? s.title_uz : s.title_ru;
    const text = blocksToText(isUz ? s.content_uz : s.content_ru);
    return title?.toLowerCase().includes(q) || text.toLowerCase().includes(q);
  };

  const q = query.trim().toLowerCase();
  const filteredPublic = useMemo(() => (q ? sections.filter((s) => match(s, q)) : sections),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sections, q, isUz]);
  const filteredPrivate = useMemo(() => (q ? privateSections.filter((s) => match(s, q)) : privateSections),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [privateSections, q, isUz]);

  const hasPrivate = privateSections.length > 0;
  const visibleList = tab === 'mine' ? filteredPrivate : filteredPublic;

  // ---------- Matnlar ----------
  const name = user?.first_name || '';
  const positionName = isUz ? employee?.position?.name_uz : employee?.position?.name_ru;
  const doneSurveys = surveys.length - pending.length;

  const stats = [
    { icon: Layers, value: loading ? '–' : String(sections.length + privateSections.length), label: isUz ? "Bo'limlar" : 'Разделов' },
    { icon: ClipboardList, value: String(pending.length), label: isUz ? 'Kutilmoqda' : 'Ожидают', hot: pending.length > 0 },
    { icon: CheckCircle2, value: String(doneSurveys), label: isUz ? 'Bajarildi' : 'Выполнено' },
  ];

  const quick = [
    { icon: Newspaper, label: isUz ? 'Yangiliklar' : 'Новости', path: '/news' },
    { icon: ClipboardList, label: isUz ? "So'rovnoma" : 'Опросы', path: '/adaptation-surveys', badge: pending.length },
    { icon: MessageSquare, label: isUz ? 'Fikr' : 'Отзыв', path: '/feedback' },
    { icon: Bell, label: isUz ? 'Xabarlar' : 'Уведомл.', path: '/notifications' },
  ];

  const go = (path: string) => {
    hapticFeedback('light');
    navigate(path);
  };

  // ---------- Bo'lim kartasi ----------
  const SectionCard = ({ section, index }: { section: Section; index: number }) => {
    const Icon = iconMap[section.icon] || iconMap.default;
    const title = isUz ? section.title_uz : section.title_ru;
    const text = blocksToText(isUz ? section.content_uz : section.content_ru);
    const mine = !section.is_public;

    return (
      <motion.button
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: Math.min(index, 8) * 0.04, duration: 0.3 }}
        onClick={() => {
          hapticFeedback('medium');
          navigate(`/section/${section._id}`);
        }}
        className="card press w-full flex items-center gap-3 p-3 text-left"
        style={{ borderRadius: 18 }}
      >
        <div className="relative w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
          style={{ background: GRAD, boxShadow: '0 8px 16px -8px rgba(227,6,19,.7)' }}>
          <Icon className="w-[22px] h-[22px] text-white" />
          {mine && (
            <span className="absolute -top-1 -right-1 w-[18px] h-[18px] rounded-full bg-white flex items-center justify-center shadow">
              <Star className="w-2.5 h-2.5 text-mobiuz-600" fill="currentColor" />
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-bold text-[15px] leading-tight truncate" style={{ color: 'var(--text-primary)' }}>
            {title}
          </h4>
          <p className="text-[12px] mt-1 line-clamp-2 leading-snug" style={{ color: 'var(--text-secondary)' }}>
            {text || (isUz ? 'Batafsil...' : 'Подробнее...')}
          </p>
        </div>
        <ChevronRight className="w-5 h-5 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
      </motion.button>
    );
  };

  return (
    <main className="pb-32">
      {/* ================= HERO ================= */}
      <section className="hero-gradient relative overflow-hidden safe-top text-white pb-16">
        <Snowfall count={55} />
        <Snowflake
          className="drift-slow absolute -right-12 -top-8 w-52 h-52 text-white/10 pointer-events-none"
          strokeWidth={1}
        />

        <div className="relative z-10 px-4 pt-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center flex-shrink-0 shadow-lg shadow-black/20">
                <Zap className="w-[22px] h-[22px] text-mobiuz-600" fill="currentColor" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-white/80 truncate">{t('app.subtitle')}</p>
                <h1 className="text-[15px] font-extrabold truncate leading-tight">{t('app.title')}</h1>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <ThemeToggle />
              <LanguageSwitcher />
            </div>
          </div>

          <motion.div
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="mt-7"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5" />
              {greetingOf(isUz)}{name ? `, ${name}` : ''} 👋
            </div>
            <h2 className="mt-3 text-[27px] font-extrabold leading-[1.12] tracking-tight max-w-[88%]">
              {t('welcome.title')}
            </h2>
            <p className="mt-2 text-[13px] text-white/85 leading-snug max-w-[82%]">
              {t('welcome.subtitle')}
            </p>
            {positionName && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-black/15 px-2.5 py-1 text-[11px] font-semibold text-white/90">
                <Briefcase className="h-3.5 w-3.5" /> {positionName}
              </div>
            )}
          </motion.div>
        </div>
        <SnowDrift />
      </section>

      {/* ================= QIDIRUV ================= */}
      <div className="relative z-20 -mt-7 px-4">
        <div className="card flex items-center gap-2.5 px-4 h-12" style={{ borderRadius: 16 }}>
          <Search className="w-[18px] h-[18px] flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isUz ? "Bo'lim qidirish..." : 'Поиск по разделам...'}
            className="flex-1 min-w-0 bg-transparent outline-none text-[15px]"
            style={{ color: 'var(--text-primary)' }}
          />
          <AnimatePresence>
            {query && (
              <motion.button
                initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                onClick={() => { hapticFeedback('light'); setQuery(''); }}
                className="w-7 h-7 rounded-full flex items-center justify-center"
                style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}
                aria-label="Clear"
              >
                <X className="w-4 h-4" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Qidiruv rejimida faqat natijalar ko'rinadi */}
      {!q && (
        <>
          {/* ================= SO'ROVNOMA (TZ: kutayotgan bo'lsa) ================= */}
          <div className="px-4 mt-4">
            <AdaptationHomeCard />
          </div>

          {/* ================= STATISTIKA ================= */}
          <div className="px-4 mt-4 grid grid-cols-3 gap-2.5">
            {stats.map(({ icon: Icon, value, label, hot }) => (
              <div key={label} className="card p-3" style={{ borderRadius: 16 }}>
                <div className="w-8 h-8 rounded-xl flex items-center justify-center mb-2"
                  style={{ background: hot ? GRAD : 'var(--red-soft)' }}>
                  <Icon className={`w-4 h-4 ${hot ? 'text-white' : 'text-mobiuz-600'}`} />
                </div>
                <div className="text-[18px] font-extrabold leading-none" style={{ color: 'var(--text-primary)' }}>
                  {value}
                </div>
                <div className="text-[11px] mt-1" style={{ color: 'var(--text-secondary)' }}>{label}</div>
              </div>
            ))}
          </div>

         

          {/* ================= YANGILIKLAR ================= */}
          {banners.length > 0 && (
            <section className="mt-5">
              <div className="flex items-center justify-between px-4 mb-2">
                <h3 className="text-[14px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  {isUz ? 'Yangiliklar' : 'Новости'}
                </h3>
                <button
                  onClick={() => go('/news')}
                  className="text-[11px] font-bold flex items-center gap-0.5 active:opacity-60"
                  style={{ color: '#e30613' }}
                >
                  {isUz ? 'Hammasi' : 'Все'}
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div
                className="flex gap-2.5 overflow-x-auto px-4 pb-1 scrollbar-hide snap-x snap-mandatory"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const w = el.firstElementChild ? (el.firstElementChild as HTMLElement).offsetWidth + 10 : 1;
                  setBannerIdx(Math.round(el.scrollLeft / w));
                }}
              >
                {banners.map((b) => {
                  const img = b.image ? getMediaUrl(typeof b.image === 'string' ? b.image : b.image.url) : '';
                  const title = isUz ? b.title_uz : b.title_ru;
                  const desc = isUz ? b.description_uz : b.description_ru;

                  return (
                    <button
                      key={b._id}
                      onClick={() => {
                        hapticFeedback('light');
                        if (b.link) window.open(b.link, '_blank');
                        else navigate('/news');
                      }}
                      className="press snap-start flex-shrink-0 w-[72%] max-w-[280px] h-32 rounded-2xl overflow-hidden relative text-left text-white hero-gradient"
                    >
                      {img && (
                        <img src={img} alt={title} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                      <div className="absolute bottom-0 p-3">
                        <h4 className="text-[13px] font-extrabold leading-tight line-clamp-1">{title}</h4>
                        {desc && <p className="text-[10.5px] text-white/80 mt-0.5 line-clamp-1 leading-snug">{desc}</p>}
                      </div>
                    </button>
                  );
                })}
              </div>

              {banners.length > 1 && (
                <div className="mt-2 flex justify-center gap-1">
                  {banners.map((b, i) => (
                    <span
                      key={b._id}
                      className="h-1.5 rounded-full transition-all"
                      style={{
                        width: i === bannerIdx ? 16 : 6,
                        background: i === bannerIdx ? '#e30613' : 'var(--border-color)',
                      }}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* ================= BO'LIMLAR ================= */}
      <section className="px-4 mt-6">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="text-[16px] font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            {q ? <Search className="w-4 h-4 text-mobiuz-600" /> : <FileText className="w-4 h-4 text-mobiuz-600" />}
            {q ? (isUz ? 'Qidiruv natijalari' : 'Результаты поиска') : isUz ? "Bo'limlar" : 'Разделы'}
          </h3>
          <span className="text-[12px] font-bold px-2.5 py-0.5 rounded-full"
            style={{ background: 'var(--red-soft)', color: '#e30613' }}>
            {q ? filteredPublic.length + filteredPrivate.length : visibleList.length}
          </span>
        </div>

        {/* Umumiy / Mening bo'limim */}
        {hasPrivate && !q && (
          <div className="card flex gap-1 rounded-2xl p-1 mb-3">
            {([
              ['all', isUz ? 'Umumiy' : 'Общее', sections.length],
              ['mine', positionName || (isUz ? "Mening bo'limim" : 'Мой отдел'), privateSections.length],
            ] as const).map(([id, label, n]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  onClick={() => { hapticFeedback('light'); setTab(id); }}
                  className="relative flex-1 min-w-0 rounded-xl py-2 text-[12px] font-bold"
                  style={{ color: active ? '#fff' : 'var(--text-secondary)' }}
                >
                  {active && (
                    <motion.span layoutId="home-tab" className="absolute inset-0 rounded-xl" style={{ background: GRAD }}
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
                  )}
                  <span className="relative flex items-center justify-center gap-1 truncate px-2">
                    {id === 'mine' && <Star className="w-3 h-3 flex-shrink-0" fill="currentColor" />}
                    <span className="truncate">{label}</span>
                    <span className="opacity-70">{n}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {loading ? (
          <div className="space-y-2.5">
            {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-[76px]" />)}
          </div>
        ) : (
          <div className="space-y-2.5">
            {(q ? [...filteredPrivate, ...filteredPublic] : visibleList).map((section, i) => (
              <SectionCard key={section._id} section={section} index={i} />
            ))}

            {(q ? filteredPublic.length + filteredPrivate.length : visibleList.length) === 0 && (
              <div className="text-center py-10">
                <Snowflake className="w-10 h-10 mx-auto mb-2" style={{ color: 'var(--text-muted)' }} />
                <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                  {q
                    ? isUz ? 'Hech narsa topilmadi' : 'Ничего не найдено'
                    : isUz ? "Hozircha bo'limlar yo'q" : 'Разделов пока нет'}
                </p>
                {q && (
                  <button onClick={() => setQuery('')} className="mt-3 text-[12px] font-bold" style={{ color: '#e30613' }}>
                    {isUz ? 'Qidiruvni tozalash' : 'Очистить поиск'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}