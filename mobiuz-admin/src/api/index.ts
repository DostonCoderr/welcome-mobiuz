import axios from "axios";

axios.defaults.withCredentials = true;

// ==================== AXIOS ====================

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});



// ==================== TYPES ====================

export interface LoginResponse {
  token: string;
  [key: string]: unknown;
}

export interface EmployeePayload {
  passport: string;
  birth_date: string;
  full_name: string;
  telegram_id?: string;
  [key: string]: unknown;
}

export interface DepartmentPayload {
  name_uz: string;
  name_ru: string;
  slug: string;
  icon?: string;
}

export interface PositionPayload {
  name_uz: string;
  name_ru: string;
  slug: string;
}

export interface SectionPayload {
  title_uz: string;
  title_ru: string;
  content_uz: string;
  content_ru: string;
  icon?: string;
  order?: number;
  is_public?: boolean;
}

export interface BannerPayload {
  title_uz: string;
  title_ru: string;
  description_uz?: string;
  description_ru?: string;
  link?: string;
  image?: string;
  order?: number;
  is_active?: boolean;
}

export interface FeedbackPayload {
  rating: number;
  comment: string;
  category?: string;
}

export interface ApiEntity {
  id: string | number;
  [key: string]: unknown;
}


// ==================== EMPLOYEES ====================

export const getEmployees = async () => {
  const { data } = await api.get("/employees");
  return data;
};

export const createEmployee = async (payload: EmployeePayload) => {
  const { data } = await api.post("/employees", payload);
  return data;
};

export const updateEmployee = async (
  id: string,
  payload: Partial<EmployeePayload>
) => {
  const { data } = await api.put(`/employees/${id}`, payload);
  return data;
};

export const deleteEmployee = async (id: string) => {
  const { data } = await api.delete(`/employees/${id}`);
  return data;
};

// ==================== DEPARTMENTS ====================

export const getDepartments = async () => {
  const { data } = await api.get("/departments");
  return data;
};

export const createDepartment = async (
  payload: DepartmentPayload
) => {
  const { data } = await api.post("/departments", payload);
  return data;
};

export const updateDepartment = async (
  id: string,
  payload: Partial<DepartmentPayload>
) => {
  const { data } = await api.put(`/departments/${id}`, payload);
  return data;
};

export const deleteDepartment = async (id: string) => {
  const { data } = await api.delete(`/departments/${id}`);
  return data;
};

// ==================== POSITIONS ====================

export const getPositions = async () => {
  const { data } = await api.get("/positions");
  return data;
};

export const createPosition = async (payload: PositionPayload) => {
  const { data } = await api.post("/positions", payload);
  return data;
};

export const updatePosition = async (
  id: string,
  payload: Partial<PositionPayload>
) => {
  const { data } = await api.put(`/positions/${id}`, payload);
  return data;
};

export const deletePosition = async (id: string) => {
  const { data } = await api.delete(`/positions/${id}`);
  return data;
};

// ==================== SECTIONS ====================

export const getSections = async () => {
  const { data } = await api.get("/sections");
  return data;
};

export const createSection = async (payload: SectionPayload) => {
  const { data } = await api.post("/sections", payload);
  return data;
};

export const updateSection = async (
  id: string,
  payload: Partial<SectionPayload>
) => {
  const { data } = await api.put(`/sections/${id}`, payload);
  return data;
};

export const deleteSection = async (id: string) => {
  const { data } = await api.delete(`/sections/${id}`);
  return data;
};

// ==================== BANNERS ====================

export const getBanners = async () => {
  const { data } = await api.get("/banners");
  return data;
};

export const createBanner = async (payload: BannerPayload) => {
  const { data } = await api.post("/banners", payload);
  return data;
};

export const updateBanner = async (
  id: string,
  payload: Partial<BannerPayload>
) => {
  const { data } = await api.put(`/banners/${id}`, payload);
  return data;
};

export const deleteBanner = async (id: string) => {
  const { data } = await api.delete(`/banners/${id}`);
  return data;
};

// ==================== FEEDBACKS ====================

export const getFeedbacks = async () => {
  const { data } = await api.get("/feedbacks");
  return data;
};

export const createFeedback = async (payload: FeedbackPayload) => {
  const { data } = await api.post("/feedbacks", payload);
  return data;
};

export const markFeedbackAsRead = async (id: string) => {
  const { data } = await api.patch(`/feedbacks/${id}/read`);
  return data;
};

export const deleteFeedback = async (id: string) => {
  const { data } = await api.delete(`/feedbacks/${id}`);
  return data;
};


// Notifications
export const getNotifications = () => api.get('/notifications').then(res => res.data);
export const getActiveNotifications = () => api.get('/notifications/active').then(res => res.data);
export const createNotification = (data: any) => api.post('/notifications', data).then(res => res.data);
export const updateNotification = (id: string, data: any) => api.put(`/notifications/${id}`, data).then(res => res.data);
export const deleteNotification = (id: string) => api.delete(`/notifications/${id}`);



// ==================== PROFILE ====================

// Profilni olish
export const getMe = async () => {
  try {
    const { data } = await api.get('/auth/me');
    return data;
  } catch (error: any) {
    // Agar 401 bo'lsa, shunchaki null qaytaramiz (xato tashlamaymiz)
    if (error.response?.status === 401) {
      return null;
    }
    throw error;
  }
};

// Profilni yangilash
export const updateProfile = (data: { name?: string; phone?: string; avatar?: string }) =>
  api.put('/auth/profile', data).then(res => res.data);

// Parolni o'zgartirish
export const changePassword = (data: { oldPassword: string; newPassword: string }) =>
  api.put('/auth/password', data).then(res => res.data);

// ==================== ADMINS ====================

// Barcha adminlar
export const getAdmins = () => api.get('/auth/users').then(res => res.data);

// Yangi admin qo'shish
export const createAdmin = (data: { name: string; email: string; password: string; role: string; phone?: string }) =>
  api.post('/auth/create-admin', data).then(res => res.data);

// Adminni o'chirish
export const deleteAdmin = (id: string) => api.delete(`/auth/users/${id}`);



export const markFeedbackRead = async (id: string) => {
  const { data } = await api.patch(`/feedbacks/${id}/read`);
  return data;
};



// ==================== ADAPTATION SURVEYS ====================

export interface AdaptationSurveyOptionPayload {
  value: string;
  label_uz: string;
  label_ru: string;
}

export interface AdaptationQuestionPayload {
  question_id: string;
  order: number;
  block?: string;
  type: "text" | "rating" | "single" | "multiple";
  title_uz: string;
  title_ru: string;
  description_uz?: string;
  description_ru?: string;
  required: boolean;
  min_rating?: number;
  max_rating?: number;
  options?: AdaptationSurveyOptionPayload[];
}

export interface AdaptationSurveyPayload {
  title_uz: string;
  title_ru: string;
  description_uz?: string;
  description_ru?: string;
  audience: "new_employees" | "all_employees" | "managers";
  status?: "draft" | "active" | "completed" | "archived";
  questions: AdaptationQuestionPayload[];
  target_days: number[];
  start_date?: string | null;
  deadline?: string | null;
  allow_edit: boolean;
  allow_anonymous: boolean;

  // TZ maydonlari
  instruction_uz?: string;
  instruction_ru?: string;
  purpose_uz?: string;
  purpose_ru?: string;
  scale_labels?: { value: number; uz: string; ru: string }[];
  invitation?: {
    enabled: boolean;
    days_after_hire: number;
    reminder_after_days: number[];
    max_reminders: number;
  };
  repeat_allowed?: boolean;
  repeat_after_days?: number;
}

export const getAdaptationSurveys = async (params?: {
  status?: string;
  search?: string;
}) => {
  const { data } = await api.get("/adaptation-surveys", { params });
  return data;
};

export const getAdaptationSurveyById = async (id: string) => {
  const { data } = await api.get(`/adaptation-surveys/${id}`);
  return data;
};

export const createAdaptationSurvey = async (
  payload: AdaptationSurveyPayload
) => {
  const { data } = await api.post("/adaptation-surveys", payload);
  return data;
};

export const updateAdaptationSurvey = async (
  id: string,
  payload: Partial<AdaptationSurveyPayload>
) => {
  const { data } = await api.put(`/adaptation-surveys/${id}`, payload);
  return data;
};

export const updateAdaptationSurveyStatus = async (
  id: string,
  status: AdaptationSurveyPayload["status"]
) => {
  const { data } = await api.patch(
    `/adaptation-surveys/${id}/status`,
    { status }
  );
  return data;
};

export const duplicateAdaptationSurvey = async (id: string) => {
  const { data } = await api.post(
    `/adaptation-surveys/${id}/duplicate`
  );
  return data;
};

export const deleteAdaptationSurvey = async (id: string) => {
  const { data } = await api.delete(`/adaptation-surveys/${id}`);
  return data;
};

export const getAdaptationSurveyResponses = async (
  surveyId: string,
  page = 1,
  limit = 20,
) => {
  const response = await api.get(
    `/adaptation-surveys/${surveyId}/responses`,
    { params: { page, limit } },
  );

  return response.data;
};

export const getAdaptationSurveyStatistics = async (id: string) => {
  const { data } = await api.get(
    `/adaptation-surveys/${id}/statistics`
  );
  return data;
};

export const getAdaptationSurveyVersions = async (id: string) => {
  const { data } = await api.get(
    `/adaptation-surveys/${id}/versions`
  );
  return data;
};



// ==================== ADAPTATION REPORTS (TZ) ====================

// Bo'sh filtrlar so'rovga qo'shilmaydi
const cleanParams = (p: Record<string, string> = {}) =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null));

export const getAdaptationReport = async (
  id: string,
  params: Record<string, string> = {}
) => {
  const { data } = await api.get(`/adaptation-surveys/admin/${id}/report`, {
    params: cleanParams(params),
  });
  return data;
};

export const getAdaptationCompare = async (id: string, employeeId: string) => {
  const { data } = await api.get(`/adaptation-surveys/admin/${id}/compare/${employeeId}`);
  return data;
};

export const createOrgSocializationTemplate = async () => {
  const { data } = await api.post('/adaptation-surveys/admin/template/org-socialization');
  return data;
};

export const downloadAdaptationExcel = async (
  id: string,
  params: Record<string, string> = {}
) => {
  const res = await api.get(`/adaptation-surveys/admin/${id}/export.xlsx`, {
    params: cleanParams(params),
    responseType: 'blob',
  });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = `adaptation-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};



// ==================== BAN MANAGEMENT ====================

export interface BanEntryInfo {
  key: string;
  bannedUntil: number;
  leftSec: number;
  ip: string;
  identifier: string;
}

export const getBans = (): Promise<BanEntryInfo[]> =>
  api.get('/admin/bans').then((res) => res.data);

export const removeBan = (key: string): Promise<{ message: string; key: string }> =>
  api.delete(`/admin/bans/${encodeURIComponent(key)}`).then((res) => res.data);

export const clearAllBans = (): Promise<{ message: string; count: number }> =>
  api.delete('/admin/bans').then((res) => res.data);