// bot/src/helpers.ts
import dotenv from 'dotenv';
import { Lang } from './translations';

dotenv.config();

const API_URL = process.env.API_URL || 'http://localhost:5000/api';
const BOT_SECRET = process.env.BOT_SECRET || '';

if (!BOT_SECRET) console.warn('⚠️ BOT_SECRET .env da yo\'q: API so\'rovlari rad etiladi');

const fetchWithBotAuth = (url: string, options: RequestInit = {}) => {
  const headers = new Headers(options.headers);
  headers.set('x-bot-secret', BOT_SECRET);
  return fetch(url, { ...options, headers, signal: AbortSignal.timeout(10_000) });
};

// Tarmoq xatosida bir marta qayta urinadi (faqat o'qish so'rovlari uchun)
const getWithRetry = async (url: string): Promise<Response> => {
  try {
    return await fetchWithBotAuth(url);
  } catch {
    await new Promise((r) => setTimeout(r, 400));
    return fetchWithBotAuth(url);
  }
};

// DD.MM.YYYY -> YYYY-MM-DD (haqiqiy sana bo'lishi va kelajakda bo'lmasligi shart)
export const convertDate = (text: string): string | null => {
  const match = text.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const d = parseInt(day, 10);
  const m = parseInt(month, 10);
  const y = parseInt(year, 10);

  const date = new Date(Date.UTC(y, m - 1, d));
  const real =
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  if (!real || y < 1900 || date.getTime() > Date.now()) return null;

  return `${year}-${month}-${day}`;
};

export const validatePassport = (text: string): boolean =>
  /^[A-Z]{2}\d{7}$/.test(text.trim().toUpperCase());

// Telegram ID bo'yicha xodimni olish
export const getEmployeeByTelegramId = async (tgId: number) => {
  try {
    const res = await getWithRetry(`${API_URL}/employees/telegram/${tgId}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data) return null;
    return { ...data, documentId: data._id || data.id };
  } catch (e: any) {
    console.error('getEmployeeByTelegramId xatosi:', e.message);
    return null;
  }
};

// Passport va sana bo'yicha xodimni tekshirish (POST: ma'lumot URL va nginx logiga tushmaydi)
export const getEmployeeByPassport = async (passport: string, isoDate: string) => {
  try {
    const res = await fetchWithBotAuth(`${API_URL}/employees/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        passport: passport.trim().toUpperCase(),
        birth_date: isoDate,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return { ...data, documentId: data._id || data.id };
  } catch (e: any) {
    console.error('getEmployeeByPassport xatosi:', e.message);
    return null;
  }
};

// Telegram ID ni xodimga bog'laydi
export const saveTelegramId = async (documentId: string, tgId: number) => {
  try {
    // 1. Shu Telegram ID ni boshqa xodimlardan tozalash
    const clearRes = await fetchWithBotAuth(`${API_URL}/employees/clear-telegram/${tgId}`, {
      method: 'PATCH',
    });
    if (!clearRes.ok) throw new Error(`clear-telegram: ${clearRes.status}`);

    // 2. Yangi xodimga biriktirish
    const res = await fetchWithBotAuth(`${API_URL}/employees/${documentId}/telegram`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telegram_id: String(tgId) }),
    });
    if (!res.ok) throw new Error(`save telegram: ${res.status}`);
    return true;
  } catch (e: any) {
    console.error('⚠️ Telegram ID saqlashda xatolik:', e.message);
    return false;
  }
};

// Tilni saqlash
export const saveLanguage = async (documentId: string, lang: Lang) => {
  try {
    const res = await fetchWithBotAuth(`${API_URL}/employees/${documentId}/language`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: lang }),
    });
    if (!res.ok) throw new Error(`language: ${res.status}`);
    return true;
  } catch (e: any) {
    console.error('⚠️ Tilni saqlashda xatolik:', e.message);
    return false;
  }
};

// Admin taklif havolasi (/start adm_<token>) orqali Telegram ID ni admin akkauntga bog'laydi.
// Token logga yozilmaydi. status: 200 ok, 400/404 yaroqsiz, 409 band, 429 ko'p urinish, 0 tarmoq xatosi
export const bindAdminTelegram = async (
  token: string,
  tgId: number,
): Promise<{ status: number; data: any }> => {
  try {
    const res = await fetchWithBotAuth(`${API_URL}/auth/bind-telegram`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, telegram_id: String(tgId) }),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  } catch (e: any) {
    console.error('bindAdminTelegram xatosi:', e.message);
    return { status: 0, data: null };
  }
};