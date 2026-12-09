// frontend/src/services/api.ts

const API_URL = import.meta.env.VITE_API_URL || 'https://api.welcome-mobi.uz/api';

const getInitData = (): string => (window as any).Telegram?.WebApp?.initData || '';

// =====================================================
// TYPES
// =====================================================

export interface Department {
  _id: string; name_ru: string; name_uz: string; slug: string; icon: string; color: string; order: number;
}

export interface Position {
  _id: string; name_ru: string; name_uz: string; slug: string; is_manager?: boolean;
}

export interface Section {
  _id: string; title_ru: string; title_uz: string; content_ru: string; content_uz: string;
  icon: string; order: number; is_active: boolean; is_public: boolean;
  department?: Department; images?: any; publishedAt?: string;
}

export interface Banner {
  _id: string; title_ru: string; title_uz: string; description_ru: string; description_uz: string;
  image: any; link: string; order: number; is_active: boolean; publishedAt?: string;
}

// passport va birth_date serverdan endi kelmaydi (mini appga yuborilmaydi)
export interface Employee {
  _id: string; passport: string; birth_date: string; department?: Department; position?: Position;
}

export interface Notification {
  _id: string; title_ru: string; title_uz: string; message_ru: string; message_uz: string;
  type: 'info' | 'section' | 'event' | 'gift'; icon?: string; is_active: boolean; link?: string;
  order: number; is_public: boolean; department?: Department; publishedAt?: string;
}

export interface Feedback {
  _id: string; rating: number; comment: string; category: string; is_read: boolean; publishedAt: string;
}

// ---------- Adaptation survey turlari ----------
export type AdaptationSurveyStatus = 'draft' | 'active' | 'completed' | 'archived';
export type AdaptationSurveyAudience = 'new_employees' | 'all_employees' | 'managers';
export type AdaptationQuestionType = 'text' | 'rating' | 'single' | 'multiple';

export interface AdaptationSurveyOption { value: string; label_uz: string; label_ru: string; }

export interface AdaptationQuestion {
  question_id: string; order: number; block?: string; type: AdaptationQuestionType;
  title_uz: string; title_ru: string; description_uz?: string; description_ru?: string;
  required: boolean; min_rating?: number; max_rating?: number; options?: AdaptationSurveyOption[];
}

export interface AdaptationSurvey {
  _id: string; title_uz: string; title_ru: string; description_uz?: string; description_ru?: string;
  status: AdaptationSurveyStatus; audience: AdaptationSurveyAudience; questions: AdaptationQuestion[];
  target_days: number[]; start_date?: string; deadline?: string; allow_edit: boolean;
  allow_anonymous: boolean; version: number; createdAt: string; updatedAt: string;
  // TZ: kirish ekrani uchun
  instruction_uz?: string; instruction_ru?: string;
  purpose_uz?: string; purpose_ru?: string;
  scale_labels?: { value: number; uz: string; ru: string }[];
  repeat_allowed?: boolean;
  response_status?: 'draft' | 'submitted' | null; completion_percentage?: number;
  already_submitted?: boolean; can_edit?: boolean;
  statistics?: { draft: number; submitted: number; total: number };
  eligible_employee_count?: number;
}

export interface AdaptationAnswer {
  question_id: string; text?: string; rating?: number; selected_options?: string[];
}

export interface AdaptationResponse {
  _id: string; survey: string; employee: string; survey_version: number; wave?: number;
  status: 'draft' | 'submitted'; answers: AdaptationAnswer[]; completion_percentage: number;
  total_score?: number; started_at: string; last_saved_at: string; submitted_at?: string;
}

export interface AdaptationSurveyAnswerData {
  survey: AdaptationSurvey; response: AdaptationResponse | null;
}

// =====================================================
// SESSIYA: Telegram initData -> qisqa muddatli token
// =====================================================
let sessionToken: string | null = sessionStorage.getItem('web_session');

export const createSession = async (): Promise<Employee | null> => {
  const initData = getInitData();

  if (import.meta.env.DEV) {
    console.log('[MiniApp]', { initDataLength: initData.length, apiUrl: API_URL });
  }

  if (!initData) return null;

  try {
    const res = await fetch(`${API_URL}/webapp/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData }),
    });

    if (!res.ok) {
      if (import.meta.env.DEV) console.warn('[Session] status', res.status);
      return null;
    }

    const data = await res.json();
    sessionToken = data.token;
    sessionStorage.setItem('web_session', data.token);
    return data.employee as Employee;
  } catch {
    return null;
  }
};

// 401 bo'lsa sessiyani bir marta yangilab, so'rovni qaytaradi
const apiFetch = async (path: string, options: RequestInit = {}, retry = true): Promise<Response> => {
  const headers = new Headers(options.headers);
  if (sessionToken) headers.set('Authorization', `Bearer ${sessionToken}`);

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (res.status === 401 && retry && (await createSession())) {
    return apiFetch(path, options, false);
  }
  return res;
};

// Adaptation so'rovnomalari: har so'rovda Telegram initData (server HMAC bilan tekshiradi)
const fetchWithTelegramAuth = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const initData = getInitData();
  if (!initData) throw new Error('Telegram initData topilmadi. Ilovani Telegram ichidan oching.');

  const headers = new Headers(options.headers);
  headers.set('x-telegram-init-data', initData);
  return fetch(url, { ...options, headers });
};

// =====================================================
// MA'LUMOTLAR
// =====================================================
export const getSectionsForEmployee = async (
  _employee?: Employee | null
): Promise<{ public: Section[]; private: Section[] }> => {
  const res = await apiFetch('/webapp/sections');
  if (!res.ok) throw new Error('Sections error');
  return res.json();
};

export const getSectionById = async (id: string): Promise<Section> => {
  const res = await apiFetch(`/webapp/sections/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('Section topilmadi');
  return res.json();
};

export const getBanners = async (): Promise<Banner[]> => {
  const res = await apiFetch('/webapp/banners');
  if (!res.ok) throw new Error('Banners error');
  return res.json();
};

export const getNotificationsForEmployee = async (
  _employee?: Employee | null
): Promise<Notification[]> => {
  const res = await apiFetch('/webapp/notifications');
  return res.ok ? res.json() : [];
};

export const createFeedback = async (data: {
  rating: number; comment?: string; category?: string;
}): Promise<Feedback> => {
  const res = await apiFetch('/webapp/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      rating: data.rating,
      comment: data.comment || '',
      category: data.category || 'general',
    }),
  });
  if (!res.ok) throw new Error('Feedback yuborishda xatolik');
  return res.json();
};

// =====================================================
// ADAPTATION SURVEYS
// =====================================================
export const getAvailableAdaptationSurveys = async (): Promise<AdaptationSurvey[]> => {
  const res = await fetchWithTelegramAuth(`${API_URL}/adaptation-surveys/available`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'So\'rovnomalarni yuklashda xatolik');
  return data.data;
};

export const getAdaptationSurvey = async (surveyId: string): Promise<AdaptationSurveyAnswerData> => {
  const res = await fetchWithTelegramAuth(`${API_URL}/adaptation-surveys/${surveyId}/respond`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'So\'rovnomani yuklashda xatolik');
  return data.data;
};

export const saveAdaptationResponse = async (
  surveyId: string,
  answers: AdaptationAnswer[],
  submit = false
): Promise<AdaptationResponse> => {
  const res = await fetchWithTelegramAuth(`${API_URL}/adaptation-surveys/${surveyId}/responses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers, submit }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Javoblarni saqlashda xatolik');
  return data.data;
};