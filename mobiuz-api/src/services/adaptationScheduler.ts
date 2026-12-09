import { AdaptationSurvey } from '../models/AdaptationSurvey';
import { AdaptationResponse } from '../models/AdaptationResponse';
import { AdaptationInvite } from '../models/AdaptationInvite';
import { Employee } from '../models/Employee';

const DAY = 86400000;
const TG = process.env.TELEGRAM_API_URL || 'https://api.telegram.org';

const T = {
  invite: {
    uz: "Assalomu alaykum! Moslashuv bo'yicha qisqa so'rovnomani to'ldirishingizni so'raymiz (35 ta fikr, 1–7 shkala).",
    ru: 'Здравствуйте! Просим пройти короткий опрос по адаптации (35 утверждений, шкала 1–7).',
  },
  remind: {
    uz: "Eslatma: moslashuv so'rovnomasi hali yakunlanmagan. Javoblaringiz saqlangan, davom ettirishingiz mumkin.",
    ru: 'Напоминание: опрос по адаптации ещё не завершён. Ваши ответы сохранены, можно продолжить.',
  },
};

async function sendTg(chatId: string, text: string, lang: 'uz' | 'ru'): Promise<boolean> {
  const url = process.env.WEBAPP_URL || 'https://welcome-mobi.uz';
  try {
    const res = await fetch(`${TG}/bot${process.env.BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        reply_markup: {
          inline_keyboard: [[{
            text: lang === 'ru' ? '📝 Пройти опрос' : "📝 So'rovnomani to'ldirish",
            web_app: { url: `${url}/adaptation-surveys` },
          }]],
        },
      }),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

let running = false;

export async function runAdaptationScheduler(): Promise<void> {
  if (running) return;
  running = true;

  try {
    const now = Date.now();
    const surveys: any[] = await AdaptationSurvey.find({
      status: 'active',
      audience: 'new_employees',
      'invitation.enabled': true,
    }).lean();

    for (const s of surveys) {
      if (s.start_date && new Date(s.start_date).getTime() > now) continue;
      if (s.deadline && new Date(s.deadline).getTime() + DAY < now) continue;

      const inv = s.invitation || {};
      const maxDays = Array.isArray(s.target_days) && s.target_days.length ? Math.max(...s.target_days) : 90;

      const employees: any[] = await Employee.find({
        is_verified: true,
        telegram_id: { $nin: [null, ''] },
        hire_date: { $ne: null },
      })
        .select('telegram_id language hire_date')
        .lean();

      for (const e of employees) {
        try {
          const days = (now - new Date(e.hire_date).getTime()) / DAY;
          if (days < (inv.days_after_hire ?? 30) || days > maxDays) continue;

          const done = await AdaptationResponse.exists({ survey: s._id, employee: e._id, status: 'submitted' });
          if (done) continue;

          const lang: 'uz' | 'ru' = e.language === 'ru' ? 'ru' : 'uz';
          const invite: any = await AdaptationInvite.findOne({ survey: s._id, employee: e._id, wave: 1 });

          // 1) Birinchi taklif
          if (!invite) {
            if (await sendTg(e.telegram_id, T.invite[lang], lang)) {
              await AdaptationInvite.create({ survey: s._id, employee: e._id, wave: 1 });
            }
            continue;
          }

          // 2) Eslatmalar
          const offsets: number[] = inv.reminder_after_days || [];
          const sent: number = invite.reminders_sent || 0;
          if (sent >= (inv.max_reminders ?? offsets.length) || sent >= offsets.length) continue;

          if (now - new Date(invite.invited_at).getTime() >= offsets[sent] * DAY) {
            if (await sendTg(e.telegram_id, T.remind[lang], lang)) {
              invite.reminders_sent = sent + 1;
              invite.last_reminder_at = new Date();
              await invite.save();
            }
          }
        } catch (err: any) {
          console.error('[adaptation-scheduler]', err?.message);
        }
      }
    }
  } finally {
    running = false;
  }
}

export function startAdaptationScheduler(): void {
  setTimeout(() => runAdaptationScheduler().catch(() => {}), 30_000);
  setInterval(() => runAdaptationScheduler().catch(() => {}), 60 * 60 * 1000);
}