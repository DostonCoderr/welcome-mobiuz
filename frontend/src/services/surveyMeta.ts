import type { AdaptationSurvey } from './api';

// So'rovnomalar uchun umumiy yordamchilar (ro'yxat, bosh sahifa, bottom bar)
export type SurveyKind = 'new' | 'draft' | 'done';

export const kindOf = (s: AdaptationSurvey): SurveyKind =>
  s.already_submitted || s.response_status === 'submitted'
    ? 'done'
    : s.response_status === 'draft'
      ? 'draft'
      : 'new';

const DAY = 86400000;

// Muddatgacha qolgan kunlar (muddat kun oxirigacha amal qiladi)
export const daysLeft = (deadline?: string): number | null => {
  if (!deadline) return null;
  const end = new Date(deadline);
  end.setHours(23, 59, 59, 999);
  return Math.ceil((end.getTime() - Date.now()) / DAY);
};

// Taxminiy vaqt: bitta savolga ~12 soniya
export const minutesOf = (s: AdaptationSurvey) => Math.max(1, Math.round((s.questions.length * 12) / 60));

// Javob saqlanganda / yuborilganda bottom bar va bosh sahifa yangilanishi uchun
export const SURVEYS_EVENT = 'surveys-updated';
export const emitSurveysUpdated = () => window.dispatchEvent(new Event(SURVEYS_EVENT));

export const BLOCK_NAMES: Record<string, { uz: string; ru: string }> = {
  organization: { uz: 'Tashkilotni tushunish', ru: 'Понимание организации' },
  team: { uz: 'Jamoadagi hamkorlik', ru: 'Взаимодействие в команде' },
  work: { uz: 'O‘z ishini tushunish', ru: 'Понимание своей работы' },
};