import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { ClipboardList, ChevronRight, Flame, Timer } from 'lucide-react';
import { usePendingSurveys } from '../../hooks/usePendingSurveys';
import { kindOf, daysLeft, minutesOf } from '../../services/surveyMeta';
import { useTelegram } from '../../hooks/useTelegram';

const GRAD = 'linear-gradient(160deg, #f5222f 0%, #e30613 55%, #b00410 100%)';

// Bosh sahifa: bajarilmagan so'rovnoma bo'lsa, eng muhimini ko'rsatadi. Yo'q bo'lsa — umuman ko'rinmaydi.
export default function AdaptationHomeCard() {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const { hapticFeedback } = useTelegram();
  const { pending } = usePendingSurveys();
  const isUz = i18n.language.startsWith('uz');

  // Avval jarayondagisi, keyin muddati eng yaqini
  const top = [...pending].sort((a, b) =>
    (kindOf(a) === 'draft' ? 0 : 1) - (kindOf(b) === 'draft' ? 0 : 1) ||
    (daysLeft(a.deadline) ?? 9999) - (daysLeft(b.deadline) ?? 9999))[0];

  const draft = top && kindOf(top) === 'draft';
  const left = top ? daysLeft(top.deadline) : null;
  const progress = top?.completion_percentage || 0;

  return (
    <AnimatePresence>
      {top && (
        <motion.button
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, height: 0 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            hapticFeedback('light');
            navigate(pending.length > 1 ? '/adaptation-surveys' : `/adaptation-surveys/${top._id}`);
          }}
          className="relative w-full overflow-hidden rounded-2xl p-4 text-left text-white"
          style={{ background: GRAD, boxShadow: '0 16px 32px -16px rgba(227,6,19,.9)' }}
        >
          <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/15 blur-xl" />

          <div className="relative flex items-center gap-3">
            <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-white/20">
              <ClipboardList className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wide text-white/80">
                {draft
                  ? (isUz ? 'So‘rovnomani yakunlang' : 'Завершите опрос')
                  : (isUz ? 'Sizni so‘rovnoma kutmoqda' : 'Вас ждёт опрос')}
                {pending.length > 1 && ` · ${pending.length}`}
              </div>
              <div className="mt-0.5 line-clamp-1 text-[15px] font-extrabold">
                {isUz ? top.title_uz : top.title_ru}
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] font-semibold text-white/85">
                <span className="flex items-center gap-1"><Timer className="h-3.5 w-3.5" /> ~{minutesOf(top)} {isUz ? 'daq' : 'мин'}</span>
                {left !== null && left >= 0 && left <= 3 && (
                  <span className="flex items-center gap-1"><Flame className="h-3.5 w-3.5" />
                    {left === 0 ? (isUz ? 'Bugun' : 'Сегодня') : isUz ? `${left} kun` : `${left} дн.`}
                  </span>
                )}
              </div>
            </div>
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-white text-[#e30613]">
              <ChevronRight className="h-5 w-5" />
            </span>
          </div>

          {draft && (
            <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/25">
              <motion.div className="h-full rounded-full bg-white" initial={{ width: 0 }}
                animate={{ width: `${progress}%` }} transition={{ duration: 0.8 }} />
            </div>
          )}
        </motion.button>
      )}
    </AnimatePresence>
  );
}