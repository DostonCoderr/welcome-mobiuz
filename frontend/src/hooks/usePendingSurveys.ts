import { useCallback, useEffect, useState } from 'react';
import { getAvailableAdaptationSurveys, type AdaptationSurvey } from '../services/api';
import { kindOf, SURVEYS_EVENT } from '../services/surveyMeta';

// Bajarilishi kerak bo'lgan so'rovnomalar (yangi + jarayonda). BottomNav va bosh sahifa uchun.
export function usePendingSurveys(pollMs = 60_000) {
  const [surveys, setSurveys] = useState<AdaptationSurvey[]>([]);

  const load = useCallback(async () => {
    try {
      setSurveys(await getAvailableAdaptationSurveys());
    } catch {
      // Telegramdan tashqarida yoki tarmoq xatosi: jimgina o'tkazib yuboramiz
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, pollMs);
    window.addEventListener(SURVEYS_EVENT, load);
    return () => {
      clearInterval(timer);
      window.removeEventListener(SURVEYS_EVENT, load);
    };
  }, [load, pollMs]);

  const pending = surveys.filter((s) => kindOf(s) !== 'done');
  return { surveys, pending, count: pending.length, reload: load };
}