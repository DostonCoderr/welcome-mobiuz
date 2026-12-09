import { useState, useMemo, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, type PanInfo } from 'framer-motion';
import {
  Bell, CheckCheck, FileText, Gift, Calendar, Info, Inbox, BellOff, RefreshCw, Check,
  ExternalLink, ChevronDown, type LucideIcon,
} from 'lucide-react';
import { useTelegram } from '../hooks/useTelegram';
import PageHeader from '../components/layout/PageHeader';
import AdaptationHomeCard from '../components/home/AdaptationHomeCard';
import { getNotificationsForEmployee, type Notification, type Employee } from '../services/api';
import { showToast } from '../utils/toast';

const GRAD = 'linear-gradient(160deg, #f5222f 0%, #e30613 55%, #b00410 100%)';
const DAY = 86400000;

const iconMap: Record<string, LucideIcon> = { info: Info, section: FileText, event: Calendar, gift: Gift };
const colorMap: Record<string, string> = { info: '#3b82f6', section: '#e30613', event: '#f59e0b', gift: '#ec4899' };

type FilterType = 'all' | 'unread' | 'info' | 'section' | 'event' | 'gift';
type Group = 'today' | 'yesterday' | 'week' | 'older';

const dateOf = (n: Notification) => {
  const v = n.publishedAt || (n as any).createdAt;
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

const groupOf = (d: Date | null): Group => {
  if (!d) return 'older';
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const t = d.getTime();
  if (t >= start.getTime()) return 'today';
  if (t >= start.getTime() - DAY) return 'yesterday';
  if (t >= start.getTime() - 6 * DAY) return 'week';
  return 'older';
};

// "5 daqiqa oldin", "2 soat oldin", "3 kun oldin"
const relTime = (d: Date | null, isUz: boolean) => {
  if (!d) return '';
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return isUz ? 'hozirgina' : 'только что';
  if (s < 3600) return isUz ? `${Math.floor(s / 60)} daqiqa oldin` : `${Math.floor(s / 60)} мин назад`;
  if (s < DAY / 1000) return isUz ? `${Math.floor(s / 3600)} soat oldin` : `${Math.floor(s / 3600)} ч назад`;
  if (s < 7 * DAY / 1000) return isUz ? `${Math.floor(s / 86400)} kun oldin` : `${Math.floor(s / 86400)} дн назад`;
  return d.toLocaleDateString(isUz ? 'uz-UZ' : 'ru-RU', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function NotificationsPage() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const { hapticFeedback, openLink } = useTelegram();
  const isUz = i18n.language === 'uz';

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterType>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('readNotifications') || '[]'); } catch { return []; }
  });

  const employee: Employee | null = useMemo(() => {
    try {
      const str = localStorage.getItem('employee');
      return str ? JSON.parse(str) : null;
    } catch {
      return null;
    }
  }, []);

  const load = useCallback(async (silent = false) => {
    try {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setNotifications(await getNotificationsForEmployee(employee));
    } catch (e) {
      console.error('Load notifications error:', e);
      showToast.error();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [employee]);

  useEffect(() => { load(); }, [load]);

  const saveRead = (ids: string[]) => {
    localStorage.setItem('readNotifications', JSON.stringify(ids));
    setReadIds(ids);
    window.dispatchEvent(new Event('notifications-updated'));
  };

  const markAsRead = (id: string) => {
    if (readIds.includes(id)) return;
    hapticFeedback('light');
    saveRead([...readIds, id]);
  };

  const markUnread = (id: string) => {
    hapticFeedback('light');
    saveRead(readIds.filter((x) => x !== id));
  };

  const markAllAsRead = () => {
    hapticFeedback('medium');
    saveRead([...new Set([...readIds, ...notifications.map((n) => n._id)])]);
    showToast.success(isUz ? "Hammasi o'qilgan" : 'Все прочитаны');
  };

  const items = useMemo(
    () => notifications
      .map((n) => ({ ...n, is_read: readIds.includes(n._id), date: dateOf(n) }))
      .sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0)),
    [notifications, readIds],
  );

  const unreadCount = items.filter((n) => !n.is_read).length;

  const counts = useMemo(() => ({
    all: items.length,
    unread: unreadCount,
    section: items.filter((n) => n.type === 'section').length,
    event: items.filter((n) => n.type === 'event').length,
    gift: items.filter((n) => n.type === 'gift').length,
    info: items.filter((n) => n.type === 'info').length,
  }), [items, unreadCount]);

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    if (filter === 'unread') return items.filter((n) => !n.is_read);
    return items.filter((n) => n.type === filter);
  }, [items, filter]);

  const grouped = useMemo(() => {
    const order: Group[] = ['today', 'yesterday', 'week', 'older'];
    return order
      .map((g) => ({ g, list: filtered.filter((n) => groupOf(n.date) === g) }))
      .filter((x) => x.list.length);
  }, [filtered]);

  const groupTitle: Record<Group, string> = {
    today: isUz ? 'Bugun' : 'Сегодня',
    yesterday: isUz ? 'Kecha' : 'Вчера',
    week: isUz ? 'Shu hafta' : 'На этой неделе',
    older: isUz ? 'Oldinroq' : 'Ранее',
  };

  const filterTabs: { id: FilterType; icon: LucideIcon; uz: string; ru: string; color: string }[] = [
    { id: 'all', icon: Bell, uz: 'Hammasi', ru: 'Все', color: '#e30613' },
    { id: 'unread', icon: Inbox, uz: "O'qilmagan", ru: 'Непрочитанные', color: '#e30613' },
    { id: 'section', icon: FileText, uz: "Bo'limlar", ru: 'Разделы', color: '#e30613' },
    { id: 'event', icon: Calendar, uz: 'Voqealar', ru: 'События', color: '#f59e0b' },
    { id: 'gift', icon: Gift, uz: "Sovg'alar", ru: 'Подарки', color: '#ec4899' },
    { id: 'info', icon: Info, uz: 'Xabarlar', ru: 'Инфо', color: '#3b82f6' },
  ];

  const onDragEnd = (id: string, isRead: boolean) => (_: unknown, info: PanInfo) => {
    if (info.offset.x <= 80) return;
    if (isRead) markUnread(id);
    else markAsRead(id);
  };

  const headerRight = (
    <div className="flex items-center gap-1.5">
      {unreadCount > 0 && (
        <button onClick={markAllAsRead} className="on-red-btn press flex h-10 items-center gap-1 rounded-full px-3 text-[11px] font-bold">
          <CheckCheck className="h-3.5 w-3.5" /> {isUz ? 'Hammasi' : 'Все'}
        </button>
      )}
      <button onClick={() => { hapticFeedback('light'); load(true); }}
        className="on-red-btn press flex h-10 w-10 items-center justify-center rounded-full" aria-label="Refresh">
        <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
      </button>
    </div>
  );

  const title = isUz ? 'Bildirishnomalar' : 'Уведомления';

  // ---------- Yuklanmoqda ----------
  if (loading) {
    return (
      <div className="min-h-dvh pb-32">
        <PageHeader title={title} back />
        <div className="relative z-10 -mt-5 space-y-2 px-4">
          <div className="skeleton h-10 rounded-full" />
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-20" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh pb-32">
      <PageHeader
        title={title}
        subtitle={unreadCount > 0 ? `${unreadCount} ${isUz ? 'ta yangi' : 'новых'}` : isUz ? 'Hammasi o‘qilgan' : 'Всё прочитано'}
        back
        right={items.length ? headerRight : undefined}
      />

      <motion.main
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 -mt-5 space-y-3 px-4"
      >
        {/* So'rovnoma kutayotgan bo'lsa — yuqorida mahkamlangan */}
        <AdaptationHomeCard />

        {items.length === 0 ? (
          <div className="card p-10 text-center">
            <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 2, repeat: Infinity }}>
              <BellOff className="mx-auto mb-4 h-16 w-16" style={{ color: 'var(--text-muted)' }} />
            </motion.div>
            <h3 className="mb-2 text-[16px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
              {isUz ? "Bildirishnomalar yo'q" : 'Нет уведомлений'}
            </h3>
            <p className="mb-5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              {isUz ? "Yangi xabarlar shu yerda ko'rinadi" : 'Новые сообщения появятся здесь'}
            </p>
            <button onClick={() => { hapticFeedback('light'); navigate('/'); }}
              className="rounded-xl px-5 py-3 text-sm font-bold text-white" style={{ background: GRAD }}>
              {isUz ? 'Bosh sahifaga' : 'На главную'}
            </button>
          </div>
        ) : (
          <>
            {/* ---------- Filtr ---------- */}
            <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 scrollbar-hide">
              {filterTabs.filter((f) => f.id === 'all' || f.id === 'unread' || counts[f.id] > 0).map(({ id, icon: Icon, uz, ru, color }) => {
                const active = filter === id;
                return (
                  <button key={id} onClick={() => { hapticFeedback('light'); setFilter(id); }}
                    className="flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold transition"
                    style={{
                      background: active ? (id === 'all' || id === 'unread' ? GRAD : color) : 'var(--bg-card)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                    }}>
                    <Icon className="h-3.5 w-3.5" /> {isUz ? uz : ru}
                    <span className="rounded-full px-1.5 text-[10px]"
                      style={{ background: active ? 'rgba(255,255,255,.25)' : 'var(--bg-secondary)' }}>
                      {counts[id]}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="px-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              {isUz ? "O'ngga suring — o'qilgan / o'qilmagan" : 'Смахните вправо — прочитано / непрочитано'}
            </p>

            {filtered.length === 0 ? (
              <div className="card p-10 text-center">
                <CheckCheck className="mx-auto mb-3 h-12 w-12 text-green-500" />
                <p className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                  {filter === 'unread'
                    ? (isUz ? "Hammasi o'qilgan 🎉" : 'Всё прочитано 🎉')
                    : (isUz ? "Bu turdagi bildirishnomalar yo'q" : 'Уведомлений этого типа нет')}
                </p>
              </div>
            ) : (
              grouped.map(({ g, list }) => (
                <section key={g} className="space-y-2">
                  <h3 className="px-1 pt-1 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    {groupTitle[g]}
                  </h3>

                  {list.map((n, i) => {
                    const Icon = iconMap[n.type] || Info;
                    const color = colorMap[n.type] || '#6b7280';
                    const nTitle = isUz ? n.title_uz : n.title_ru;
                    const message = isUz ? n.message_uz : n.message_ru;
                    const open = openId === n._id;

                    return (
                      <div key={n._id} className="relative">
                        {/* Surish ostidagi fon */}
                        <div className="absolute inset-0 flex items-center rounded-[18px] pl-5 text-white"
                          style={{ background: n.is_read ? '#6b7280' : '#10b981' }}>
                          {n.is_read ? <Inbox className="h-5 w-5" /> : <Check className="h-5 w-5" />}
                        </div>

                        <motion.div
                          initial={{ y: 10, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ delay: Math.min(i, 6) * 0.03 }}
                          drag="x"
                          dragConstraints={{ left: 0, right: 0 }}
                          dragElastic={{ left: 0, right: 0.5 }}
                          onDragEnd={onDragEnd(n._id, n.is_read)}
                          className="card relative touch-pan-y overflow-hidden"
                          style={{ background: n.is_read ? 'var(--bg-card)' : 'var(--red-soft)' }}
                        >
                          {!n.is_read && <div className="absolute left-0 top-0 h-full w-1" style={{ background: '#e30613' }} />}

                          <button
                            onClick={() => {
                              hapticFeedback('light');
                              markAsRead(n._id);
                              setOpenId(open ? null : n._id);
                            }}
                            className="flex w-full items-start gap-3 p-3.5 text-left"
                          >
                            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}18` }}>
                              <Icon className="h-5 w-5" style={{ color }} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="mb-0.5 flex items-center gap-2">
                                <h4 className="truncate text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>{nTitle}</h4>
                                {!n.is_read && <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-mobiuz-600" />}
                              </div>
                              <p className={`text-[12px] leading-snug ${open ? '' : 'line-clamp-2'}`} style={{ color: 'var(--text-secondary)' }}>
                                {message}
                              </p>
                              <p className="mt-1 text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>{relTime(n.date, isUz)}</p>
                            </div>
                            <motion.div animate={{ rotate: open ? 180 : 0 }} className="mt-2">
                              <ChevronDown className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
                            </motion.div>
                          </button>

                          <AnimatePresence initial={false}>
                            {open && (
                              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                                <div className="flex gap-2 px-3.5 pb-3.5">
                                  {n.link && (
                                    <button onClick={() => { hapticFeedback('medium'); openLink(n.link!); }}
                                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-[12px] font-bold text-white"
                                      style={{ background: GRAD }}>
                                      <ExternalLink className="h-3.5 w-3.5" /> {isUz ? 'Ochish' : 'Открыть'}
                                    </button>
                                  )}
                                  <button onClick={() => (n.is_read ? markUnread(n._id) : markAsRead(n._id))}
                                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-[12px] font-bold"
                                    style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}>
                                    {n.is_read ? <Inbox className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                                    {n.is_read ? (isUz ? "O'qilmagan qilish" : 'Не прочитано') : (isUz ? "O'qilgan" : 'Прочитано')}
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      </div>
                    );
                  })}
                </section>
              ))
            )}
          </>
        )}
      </motion.main>
    </div>
  );
}