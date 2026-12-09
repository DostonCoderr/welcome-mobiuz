// bot/src/bot.ts
import { Telegraf, Markup, Context } from 'telegraf';
import dotenv from 'dotenv';
import { translations, Lang } from './translations';
import {
  convertDate,
  validatePassport,
  getEmployeeByTelegramId,
  getEmployeeByPassport,
  saveTelegramId,
  saveLanguage,
  bindAdminTelegram,
} from './helpers';

dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN!;
const WEBAPP_URL = process.env.WEBAPP_URL || 'http://localhost:5172';
const ADMIN_PANEL_URL = process.env.ADMIN_PANEL_URL || 'http://localhost:5173';
const HR_PHONE = process.env.HR_PHONE || '+998 XX XXX XX XX';

if (!BOT_TOKEN) {
  console.error('❌ BOT_TOKEN topilmadi!');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);
const HTML = { parse_mode: 'HTML' as const };

// ==================== XAVFSIZLIK ====================
interface SecurityRecord {
  attempts: number;
  blockedUntil: number | null;
}
const securityMap = new Map<number, SecurityRecord>();

const checkBruteForce = (tgId: number): { allowed: boolean; waitMinutes?: number } => {
  const record = securityMap.get(tgId) || { attempts: 0, blockedUntil: null };
  const now = Date.now();

  if (record.blockedUntil && record.blockedUntil > now) {
    const waitMinutes = Math.ceil((record.blockedUntil - now) / 60000);
    return { allowed: false, waitMinutes };
  }

  if (record.blockedUntil && record.blockedUntil <= now) {
    record.attempts = 0;
    record.blockedUntil = null;
  }

  return { allowed: true };
};

const registerFailedAttempt = (tgId: number): void => {
  const record = securityMap.get(tgId) || { attempts: 0, blockedUntil: null };
  record.attempts += 1;

  if (record.attempts >= 3) {
    record.blockedUntil = Date.now() + 5 * 60 * 1000;
    record.attempts = 0;
  }

  securityMap.set(tgId, record);
};

const clearSecurityRecord = (tgId: number): void => {
  securityMap.delete(tgId);
};

const sanitizeInput = (input: string): string => {
  return input.trim().replace(/[<>]/g, '').slice(0, 50);
};

// ==================== STATE ====================
// Xodim oqimi: til -> passport -> tug'ilgan sana -> done
// Admin oqimi menyuda YO'Q: admin faqat admin paneldan berilgan havola orqali ulanadi
interface UserState {
  step: 'passport' | 'birthdate' | 'done';
  lang: Lang;
  attempts: number;
  passport?: string;
  docId?: string;
}

const states = new Map<number, UserState>();
const MAX_ATTEMPTS = 3;

const guessLang = (ctx: Context): Lang =>
  ctx.from?.language_code?.startsWith('ru') ? 'ru' : 'uz';

const buildWebAppUrl = (_docId: string, lang: string) => `${WEBAPP_URL}/?lang=${lang}`;

async function resolveState(ctx: Context): Promise<UserState | undefined> {
  const tgId = ctx.from!.id;
  const cached = states.get(tgId);
  if (cached) return cached;

  const emp = await getEmployeeByTelegramId(tgId);
  if (!emp) return undefined;

  const lang: Lang = emp.language === 'ru' || emp.language === 'uz' ? emp.language : guessLang(ctx);
  const restored: UserState = { step: 'done', lang, attempts: 0, docId: emp.documentId };
  states.set(tgId, restored);
  return restored;
}

// ==================== KEYBOARDS ====================
const langKeyboard = () =>
  Markup.inlineKeyboard([
    [
      Markup.button.callback('🇺🇿 O\'zbekcha', 'start_lang_uz'),
      Markup.button.callback('🇷🇺 Русский', 'start_lang_ru'),
    ],
  ]);

const cancelKeyboard = (lang: Lang) =>
  Markup.inlineKeyboard([
    [Markup.button.callback(translations[lang].btnCancel, 'cancel')],
  ]);

// Asosiy menyu: WebApp, yordam va tilni almashtirish
const mainKeyboard = (lang: Lang, docId: string) => {
  const t = translations[lang];

  return Markup.inlineKeyboard([
    [Markup.button.webApp(t.btnOpen, buildWebAppUrl(docId, lang))],
    [
      Markup.button.callback(t.btnHelp, 'show_help'),
      Markup.button.callback(t.btnLang, 'show_lang'),
    ],
  ]);
};

// Menyudan til almashtirish callbacklari start_lang_* emas, lang_* handlerga boradi
const menuLangKeyboard = () =>
  Markup.inlineKeyboard([
    [
      Markup.button.callback('🇺🇿 O\'zbekcha', 'lang_uz'),
      Markup.button.callback('🇷🇺 Русский', 'lang_ru'),
    ],
  ]);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ==================== ADMIN ULANISHI (deep link) ====================
// Admin paneldagi havola: https://t.me/<bot>?start=adm_<token>
const ADMIN_TEXT = {
  uz: {
    checking: '🔐 Havola tekshirilmoqda…',
    ok: (name: string, role: string) =>
      `✅ <b>Telegram admin akkauntga bog'landi!</b>\n\n` +
      `┌ 👤 <b>${esc(name)}</b>\n` +
      `└ 🛡️ Rol: <b>${role === 'admin' ? 'Admin' : 'HR'}</b>\n\n` +
      `Endi admin panelga kiring. Kirish va parolni tiklash kodlari shu chatga keladi.`,
    invalid:
      `❌ <b>Havola yaroqsiz yoki muddati o'tgan</b>\n\n` +
      `Havola 24 soat amal qiladi va faqat bir marta ishlaydi.\n` +
      `Administratordan yangi havola so'rang.`,
    taken:
      `⚠️ <b>Bu Telegram akkaunt boshqa adminga bog'langan</b>\n\n` +
      `Boshqa akkaunt bilan oching yoki administratorga murojaat qiling.`,
    tooMany: `⛔ Juda ko'p urinish. 15 daqiqadan keyin qayta urinib ko'ring.`,
    error: `⚠️ Serverga ulanib bo'lmadi. Birozdan keyin havolani qayta oching.`,
    openPanel: '🖥 Admin panelni ochish',
    legacy:
      `ℹ️ Admin akkauntni ulash endi faqat havola orqali.\n\n` +
      `Admin panelda <b>Sozlamalar → Adminlar</b> bo'limidan havola oling va uni Telegramda oching.`,
  },
  ru: {
    checking: '🔐 Проверяем ссылку…',
    ok: (name: string, role: string) =>
      `✅ <b>Telegram привязан к админ-аккаунту!</b>\n\n` +
      `┌ 👤 <b>${esc(name)}</b>\n` +
      `└ 🛡️ Роль: <b>${role === 'admin' ? 'Админ' : 'HR'}</b>\n\n` +
      `Теперь войдите в админ-панель. Коды входа и восстановления пароля будут приходить в этот чат.`,
    invalid:
      `❌ <b>Ссылка недействительна или устарела</b>\n\n` +
      `Ссылка действует 24 часа и только один раз.\n` +
      `Попросите администратора создать новую.`,
    taken:
      `⚠️ <b>Этот Telegram уже привязан к другому администратору</b>\n\n` +
      `Откройте ссылку с другого аккаунта или обратитесь к администратору.`,
    tooMany: `⛔ Слишком много попыток. Повторите через 15 минут.`,
    error: `⚠️ Не удалось связаться с сервером. Откройте ссылку ещё раз чуть позже.`,
    openPanel: '🖥 Открыть админ-панель',
    legacy:
      `ℹ️ Привязка админ-аккаунта теперь только по ссылке.\n\n` +
      `Получите ссылку в админ-панели: <b>Настройки → Администраторы</b> и откройте её в Telegram.`,
  },
};

// Telegram faqat https havolani tugma sifatida qabul qiladi (localhost emas)
const panelKeyboard = (lang: Lang) =>
  /^https:\/\//.test(ADMIN_PANEL_URL)
    ? Markup.inlineKeyboard([[Markup.button.url(ADMIN_TEXT[lang].openPanel, ADMIN_PANEL_URL)]])
    : undefined;

async function handleAdminLink(ctx: Context, token: string) {
  const tgId = ctx.from!.id;
  const lang = guessLang(ctx);
  const a = ADMIN_TEXT[lang];

  const wait = await ctx.reply(a.checking);
  const r = await bindAdminTelegram(token, tgId);
  await ctx.deleteMessage(wait.message_id).catch(() => { });

  if (r.status === 200) {
    const kb = panelKeyboard(lang);
    const text = a.ok(r.data?.name || '', r.data?.role || 'hr') +
      (kb ? '' : `\n\n👉 ${esc(ADMIN_PANEL_URL)}`);
    return ctx.reply(text, kb ? { ...HTML, ...kb } : HTML);
  }
  if (r.status === 404 || r.status === 400) return ctx.reply(a.invalid, HTML);
  if (r.status === 409) return ctx.reply(a.taken, HTML);
  if (r.status === 429) return ctx.reply(a.tooMany, HTML);
  return ctx.reply(a.error, HTML);
}

// ==================== /start ====================
bot.start(async (ctx) => {
  const tgId = ctx.from.id;
  const name = esc(ctx.from.first_name || '');

  // /start adm_<token> -> admin ulanishi (xodim oqimiga tegmaydi)
  const payload = String((ctx as any).payload ?? ctx.message.text.split(' ')[1] ?? '').trim();
  if (payload.startsWith('adm_')) {
    return handleAdminLink(ctx, payload.slice(4));
  }

  states.delete(tgId);
  clearSecurityRecord(tgId);

  // Eski reply-klaviatura (Открыть книгу / Помощь / Язык) qolgan bo'lsa, olib tashlaymiz
  const tmp = await ctx.reply('⏳', Markup.removeKeyboard());
  await ctx.deleteMessage(tmp.message_id).catch(() => { });

  const caption =
    `👋 <b>Assalomu alaykum, ${name}!</b>\n\n` +
    `<b>Mobiuz Welcome Book</b> — yangi xodimlar uchun qo'llanma.\n\n` +
    `Davom etish uchun tilni tanlang · Выберите язык:`;

  try {
    await ctx.replyWithPhoto('https://welcome-mobi.uz/logo.png', {
      caption,
      parse_mode: 'HTML',
      ...langKeyboard(),
    });
  } catch {
    await ctx.reply(caption, { ...HTML, ...langKeyboard() });
  }
});

// ==================== TIL TANLASH (START) -> to'g'ridan-to'g'ri xodim oqimi ====================
async function startEmployeeFlow(ctx: Context, lang: Lang) {
  const tgId = ctx.from!.id;

  const existing = await getEmployeeByTelegramId(tgId);
  if (existing) {
    states.set(tgId, { step: 'done', lang, attempts: 0, docId: existing.documentId });
    return ctx.reply(translations[lang].welcomeBack(esc(ctx.from!.first_name || '')), {
      ...HTML,
      ...mainKeyboard(lang, existing.documentId),
    });
  }

  states.set(tgId, { step: 'passport', lang, attempts: 0 });
  return ctx.reply(
    `${translations[lang].startAuth}\n\n${translations[lang].stepPassport()}`,
    { ...HTML, ...cancelKeyboard(lang) }
  );
}

bot.action(/^start_lang_(uz|ru)$/, async (ctx) => {
  const lang = ctx.match[1] as Lang;
  await ctx.answerCbQuery();
  await ctx.deleteMessage().catch(() => { });
  return startEmployeeFlow(ctx, lang);
});

// Eski xabarlardagi "Men xodimman / Men adminman" tugmalari bosilsa
bot.action('role_employee', async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.deleteMessage().catch(() => { });
  return startEmployeeFlow(ctx, states.get(ctx.from.id)?.lang || guessLang(ctx));
});

bot.action('role_admin', async (ctx) => {
  await ctx.answerCbQuery();
  await ctx.deleteMessage().catch(() => { });
  const lang = states.get(ctx.from.id)?.lang || guessLang(ctx);
  return ctx.reply(ADMIN_TEXT[lang].legacy, HTML);
});

// ==================== /help, /language ====================
const showHelp = async (ctx: Context) => {
  const state = await resolveState(ctx);
  const lang = state?.lang ?? guessLang(ctx);
  return ctx.reply(translations[lang].help(HR_PHONE), HTML);
};

const showLanguage = async (ctx: Context) => {
  const state = await resolveState(ctx);
  const lang = state?.lang ?? guessLang(ctx);

  return ctx.reply(translations[lang].langPick, {
    ...HTML,
    ...menuLangKeyboard(),
  });
};

bot.action('show_help', async (ctx) => {
  await ctx.answerCbQuery();
  return showHelp(ctx);
});

bot.action('show_lang', async (ctx) => {
  await ctx.answerCbQuery();
  return showLanguage(ctx);
});

bot.command('help', showHelp);
bot.command('language', showLanguage);

bot.hears([translations.uz.btnHelp, translations.ru.btnHelp], showHelp);
bot.hears([translations.uz.btnLang, translations.ru.btnLang], showLanguage);

// ==================== TIL ALMASHTIRISH (MENYUDAN) ====================
bot.action(/^lang_(uz|ru)$/, async (ctx) => {
  const lang = ctx.match[1] as Lang;
  const tgId = ctx.from.id;
  const t = translations[lang];
  await ctx.answerCbQuery();

  const state = await resolveState(ctx);

  if (state?.step === 'done' && state.docId) {
    state.lang = lang;
    states.set(tgId, state);
    saveLanguage(state.docId, lang);

    await ctx.deleteMessage().catch(() => { });
    return ctx.reply(t.langChanged, { ...HTML, ...mainKeyboard(lang, state.docId) });
  }

  states.set(tgId, { step: 'passport', lang, attempts: 0 });
  await ctx.editMessageText(`${t.startAuth}\n\n${t.stepPassport()}`, {
    ...HTML,
    ...cancelKeyboard(lang),
  });
});

// ==================== BEKOR QILISH ====================
bot.action('cancel', async (ctx) => {
  const state = states.get(ctx.from.id);
  const lang = state?.lang ?? guessLang(ctx);
  states.delete(ctx.from.id);
  await ctx.answerCbQuery();
  await ctx.editMessageText(translations[lang].cancelled).catch(() => { });
});

// ==================== MATN (TASDIQLASH OQIMI) ====================
bot.on('text', async (ctx) => {
  const tgId = ctx.from.id;
  const text = ctx.message.text.trim();
  const state = await resolveState(ctx);

  if (!state) return ctx.reply(translations[guessLang(ctx)].useStart);
  if (state.step === 'done') return;

  const t = translations[state.lang];

  // ---------- 1-qadam: PASSPORT ----------
  if (state.step === 'passport') {
    const security = checkBruteForce(tgId);
    if (!security.allowed) {
      return ctx.reply(
        `⛔ <b>Juda ko'p urinish!</b>\n\nIltimos, ${security.waitMinutes} daqiqadan so'ng qayta urinib ko'ring.`,
        HTML
      );
    }

    const cleanText = sanitizeInput(text);

    if (!validatePassport(cleanText)) {
      registerFailedAttempt(tgId);
      state.attempts++;
      if (state.attempts >= MAX_ATTEMPTS) {
        states.delete(tgId);
        return ctx.reply(t.tooMany, HTML);
      }
      return ctx.reply(t.invalidPassport(MAX_ATTEMPTS - state.attempts), {
        ...HTML,
        ...cancelKeyboard(state.lang),
      });
    }

    state.passport = cleanText.toUpperCase();
    state.step = 'birthdate';
    state.attempts = 0;
    states.set(tgId, state);

    return ctx.reply(t.stepBirth(state.passport), { ...HTML, ...cancelKeyboard(state.lang) });
  }

  // ---------- 2-qadam: TUG'ILGAN SANA ----------
  if (state.step === 'birthdate') {
    const security = checkBruteForce(tgId);
    if (!security.allowed) {
      return ctx.reply(
        `⛔ <b>Juda ko'p urinish!</b>\n\nIltimos, ${security.waitMinutes} daqiqadan so'ng qayta urinib ko'ring.`,
        HTML
      );
    }

    const cleanText = sanitizeInput(text);
    const isoDate = convertDate(cleanText);

    if (!isoDate) {
      registerFailedAttempt(tgId);
      state.attempts++;
      if (state.attempts >= MAX_ATTEMPTS) {
        states.delete(tgId);
        return ctx.reply(t.tooMany, HTML);
      }
      return ctx.reply(t.invalidDate(MAX_ATTEMPTS - state.attempts), {
        ...HTML,
        ...cancelKeyboard(state.lang),
      });
    }

    const employee = await getEmployeeByPassport(state.passport!, isoDate);

    if (!employee) {
      registerFailedAttempt(tgId);
      states.delete(tgId);
      return ctx.reply(t.notFound(HR_PHONE), HTML);
    }

    if (employee.telegram_id && String(employee.telegram_id) !== String(tgId)) {
      registerFailedAttempt(tgId);
      states.delete(tgId);
      return ctx.reply(t.notFound(HR_PHONE), HTML);
    }

    clearSecurityRecord(tgId);

    const saved = await saveTelegramId(employee.documentId, tgId);
    if (!saved) {
      states.delete(tgId);
      return ctx.reply(t.error(HR_PHONE), HTML);
    }
    saveLanguage(employee.documentId, state.lang);

    const fullEmployee = await getEmployeeByTelegramId(tgId);
    const empData = fullEmployee || employee;

    states.set(tgId, { step: 'done', lang: state.lang, attempts: 0, docId: empData.documentId });

    const pos = empData.position;
    const dep = empData.department;
    const position =
      (state.lang === 'ru' ? pos?.name_ru : pos?.name_uz) || pos?.name_uz || t.defaultPosition;
    const department =
      (state.lang === 'ru' ? dep?.name_ru : dep?.name_uz) || dep?.name_uz || '';

    return ctx.reply(
      t.verified({ passport: empData.passport, position, department }),
      { ...HTML, ...mainKeyboard(state.lang, empData.documentId) }
    );
  }
});

// ==================== XATOLARNI USHLASH ====================
bot.catch(async (err, ctx) => {
  console.error('❌ Bot xatosi:', err);
  try {
    const lang = states.get(ctx.from?.id ?? 0)?.lang ?? guessLang(ctx);
    await ctx.reply(translations[lang].error(HR_PHONE), HTML);
  } catch { }
});

// ==================== LAUNCH ====================
bot.telegram.setMyCommands([
  { command: 'start', description: 'Boshlash / Начать' },
  { command: 'help', description: 'Yordam / Помощь' },
  { command: 'language', description: 'Til / Язык' },
]);

console.log('🚀 Bot ishga tushmoqda...');
bot.launch().then(() => console.log('✅ Bot ishlayapti!'));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));