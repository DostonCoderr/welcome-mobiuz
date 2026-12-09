import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useAnimation,
  useReducedMotion,
  type Variants,
} from 'framer-motion';
import {
  Lock,
  Mail,
  Loader2,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  Sparkles,
  Check,
  CheckCircle2,
  HelpCircle,
  KeyRound,
  Send,
  RefreshCw,
  Users,
  ClipboardList,
  Newspaper,
  MessageSquare,
  type LucideIcon,
} from 'lucide-react';
import { useLang, type Lang } from '../hooks/useLang';
import Snowfall from '../components/Snowfall';

// =====================================================
// SOZLAMALAR
// =====================================================

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const BOT_USERNAME = 'mobiuz_welcome_bot';

const CODE_TTL = 300;
const RESEND_COOLDOWN = 45;
const REDIRECT_DELAY = 1300;

// Fon videolari tashqi CDN dan olinadi (Mixkit, bepul litsenziya) — repoda .mp4 saqlanmaydi.
// O'zingiznikini qo'ymoqchi bo'lsangiz: .env -> VITE_LOGIN_VIDEO_URL=https://.../video.mp4
// Har bir fon uchun bir nechta manzil: birinchisi ochilmasa, keyingisi sinab ko'riladi.
type BgId = 'embers' | 'ash' | 'dust' | 'off';
const CUSTOM_VIDEO = (import.meta.env.VITE_LOGIN_VIDEO_URL as string | undefined)?.trim();
const BG_SOURCES: Record<Exclude<BgId, 'off'>, string[]> = {
  embers: [
    ...(CUSTOM_VIDEO ? [CUSTOM_VIDEO] : []),
    'https://assets.mixkit.co/videos/3465/3465-720.mp4',
    'https://assets.mixkit.co/videos/3465/3465-360.mp4',
  ],
  ash: [
    'https://assets.mixkit.co/videos/18137/18137-720.mp4',
    'https://assets.mixkit.co/videos/18137/18137-360.mp4',
  ],
  dust: [
    'https://assets.mixkit.co/videos/4407/4407-720.mp4',
    'https://assets.mixkit.co/videos/4407/4407-360.mp4',
  ],
};
const BG_IDS: BgId[] = ['embers', 'ash', 'dust', 'off'];
const LS_BG = 'admin_login_bg';
const BG_LABELS: Record<Lang, Record<BgId, string>> = {
  uz: { embers: 'Uchqunlar', ash: "Cho'g'", dust: 'Zarralar', off: "O'chiq" },
  ru: { embers: 'Искры', ash: 'Угли', dust: 'Частицы', off: 'Выкл' },
};

const readBg = (): BgId => {
  try {
    const v = localStorage.getItem(LS_BG) as BgId | null;
    return v && BG_IDS.includes(v) ? v : 'embers';
  } catch {
    return 'embers';
  }
};

// Sekin internet yoki "trafikni tejash" rejimida video yuklanmaydi
const slowNetwork = (): boolean => {
  const c = (navigator as any).connection;
  return !!c && (c.saveData === true || /(^|-)2g$|3g/.test(String(c.effectiveType || '')));
};

const SHOW_SNOW = true;

const LS_EMAIL = 'admin_remember_email';

interface LoginPageProps {
  onLogin?: () => void;
}

// ✅ YANGI: 'forgot-code' qo'shildi
type View = 'login' | 'code' | 'forgot-email' | 'forgot-code' | 'forgot-reset' | 'success';

// =====================================================
// TARJIMALAR
// =====================================================

const T = {
  uz: {
    pageTitle: 'Kirish · Mobiuz Admin',
    brandSub: 'Control Center',
    secure: 'Himoyalangan ulanish',
    badge: 'HR boshqaruv tizimi',
    headline: "Welcome Book'ni boshqaring.",
    sub: "Xodimlar, so'rovnomalar, yangiliklar va fikr-mulohazalar: hammasi bitta xavfsiz panelda.",
    features: [
      { title: 'Xodimlar', text: 'Tasdiqlash va lavozimlar' },
      { title: "So'rovnomalar", text: 'Moslashuv natijalari' },
      { title: 'Yangiliklar', text: 'Bannerlar va bildirishnomalar' },
      { title: 'Fikr-mulohaza', text: 'Xodimlar baholari' },
    ],
    assurance: [
      'Telegram orqali ikki bosqichli tasdiqlash',
      'Sessiya 12 soat amal qiladi',
      "Barcha amallar rol bo'yicha himoyalangan",
    ],

    stepLogin: 'Kirish',
    stepCode: 'Tasdiqlash',
    stepDone: 'Tayyor',
    stepEmail: 'Email',
    stepReset: 'Yangi parol',

    title: 'Xush kelibsiz',
    subtitle: 'Davom etish uchun hisobingizga kiring',
    email: 'Email',
    emailPh: 'admin@mobiuz.uz',
    password: 'Parol',
    remember: 'Meni eslab qol',
    forgot: 'Parolni unutdingizmi?',
    submit: 'Kirish',
    submitting: 'Kirilmoqda…',
    caps: 'Caps Lock yoqilgan',
    showPass: "Parolni ko'rsatish",
    hidePass: 'Parolni yashirish',
    emailInvalid: "Email manzilini to'g'ri kiriting",
    passEmpty: 'Parolni kiriting',

    codeTitle: 'Tasdiqlash kodi',
    codeSub: 'Telegramingizga yuborilgan 6 xonali kodni kiriting',
    codeLabel: 'Tasdiqlash kodi',
    codeHint: 'Kod @' + BOT_USERNAME + ' botidan keladi',
    openTelegram: 'Telegramni ochish',
    resend: 'Kodni qayta yuborish',
    resendIn: 'Qayta yuborish: {s} s',
    resent: 'Yangi kod Telegramingizga yuborildi',
    verify: 'Tasdiqlash',
    verifying: 'Tekshirilmoqda…',
    backToLogin: 'Orqaga qaytish',
    expiresIn: 'Amal qilish muddati',

    forgotTitle: 'Parolni tiklash',
    forgotSub: 'Emailingizni kiriting, Telegramingizga tiklash kodi yuboramiz',
    forgotSubmit: 'Kod yuborish',
    forgotSending: 'Yuborilmoqda…',
    forgotSentNote: "Agar bunday hisob mavjud bo'lsa, kod Telegramga yuborildi",
    forgotCodeTitle: 'Yangi parol',
    forgotCodeSub: 'Telegramga kelgan kodni va yangi parolni kiriting',
    newPassword: 'Yangi parol',
    confirmPassword: 'Parolni takrorlang',
    passPh: 'Kamida 8 belgi',
    passMin: "Parol kamida 8 belgidan iborat bo'lsin",
    passMismatch: 'Parollar mos kelmadi',
    strength: ['Juda zaif', 'Zaif', "O'rtacha", 'Yaxshi', 'Kuchli'],
    resetBtn: 'Parolni yangilash',
    resetting: 'Yangilanmoqda…',
    resetSuccess: "Parol o'zgartirildi. Yangi parol bilan kiring",
    back: 'Orqaga',

    // ✅ YANGI: kod tekshirish sahifasi uchun
    resetCodeTitle: 'Tiklash kodi',
    resetCodeSub: 'Telegramingizga yuborilgan 6 xonali kodni kiriting',

    successTitle: 'Xush kelibsiz',
    successSub: 'Panel ochilmoqda…',

    errors: {
      invalid: 'Email yoki parol xato',
      tooMany: "Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring",
      network: "Serverga ulanib bo'lmadi. Internetni tekshiring",
      generic: "Xatolik yuz berdi. Qayta urinib ko'ring",
      codeInvalid: "Kod xato yoki muddati o'tgan",
      codeExpired: "Kod muddati tugadi. Yangi kod so'rang",
      telegram:
        "Telegramga kod yuborib bo'lmadi. Hisobingiz Telegramga bog'langanini tekshiring yoki administratorga murojaat qiling",
      sessionLost: 'Sessiya tugadi. Qaytadan kiring',
      tooManyWithTime: "Juda ko'p urinish. {mins} daqiqadan keyin qayta urinib ko'ring",
    },
  },
  ru: {
    pageTitle: 'Вход · Mobiuz Admin',
    brandSub: 'Control Center',
    secure: 'Защищённое соединение',
    badge: 'Система управления HR',
    headline: 'Управляйте Welcome Book.',
    sub: 'Сотрудники, опросы, новости и отзывы — всё в одной защищённой панели.',
    features: [
      { title: 'Сотрудники', text: 'Подтверждение и должности' },
      { title: 'Опросы', text: 'Итоги адаптации' },
      { title: 'Новости', text: 'Баннеры и уведомления' },
      { title: 'Отзывы', text: 'Оценки сотрудников' },
    ],
    assurance: [
      'Двухэтапное подтверждение через Telegram',
      'Сессия действует 12 часов',
      'Все действия защищены по ролям',
    ],

    stepLogin: 'Вход',
    stepCode: 'Подтверждение',
    stepDone: 'Готово',
    stepEmail: 'Email',
    stepReset: 'Новый пароль',

    title: 'Добро пожаловать',
    subtitle: 'Войдите в аккаунт, чтобы продолжить',
    email: 'Email',
    emailPh: 'admin@mobiuz.uz',
    password: 'Пароль',
    remember: 'Запомнить меня',
    forgot: 'Забыли пароль?',
    submit: 'Войти',
    submitting: 'Входим…',
    caps: 'Включён Caps Lock',
    showPass: 'Показать пароль',
    hidePass: 'Скрыть пароль',
    emailInvalid: 'Введите корректный email',
    passEmpty: 'Введите пароль',

    codeTitle: 'Код подтверждения',
    codeSub: 'Введите 6-значный код, отправленный вам в Telegram',
    codeLabel: 'Код подтверждения',
    codeHint: 'Код приходит от бота @' + BOT_USERNAME,
    openTelegram: 'Открыть Telegram',
    resend: 'Отправить код ещё раз',
    resendIn: 'Повторная отправка: {s} с',
    resent: 'Новый код отправлен в Telegram',
    verify: 'Подтвердить',
    verifying: 'Проверка…',
    backToLogin: 'Назад',
    expiresIn: 'Срок действия',

    forgotTitle: 'Восстановление пароля',
    forgotSub: 'Введите email, мы отправим код восстановления в Telegram',
    forgotSubmit: 'Отправить код',
    forgotSending: 'Отправка…',
    forgotSentNote: 'Если такой аккаунт существует, код отправлен в Telegram',
    forgotCodeTitle: 'Новый пароль',
    forgotCodeSub: 'Введите код из Telegram и новый пароль',
    newPassword: 'Новый пароль',
    confirmPassword: 'Повторите пароль',
    passPh: 'Не менее 8 символов',
    passMin: 'Пароль должен содержать не менее 8 символов',
    passMismatch: 'Пароли не совпадают',
    strength: ['Очень слабый', 'Слабый', 'Средний', 'Хороший', 'Надёжный'],
    resetBtn: 'Обновить пароль',
    resetting: 'Обновляем…',
    resetSuccess: 'Пароль изменён. Войдите с новым паролем',
    back: 'Назад',

    // ✅ YANGI: kod tekshirish sahifasi uchun
    resetCodeTitle: 'Код восстановления',
    resetCodeSub: 'Введите 6-значный код, отправленный в Telegram',

    successTitle: 'Добро пожаловать',
    successSub: 'Открываем панель…',

    errors: {
      invalid: 'Неверный email или пароль',
      tooMany: 'Слишком много попыток. Повторите позже',
      network: 'Не удалось подключиться к серверу. Проверьте интернет',
      generic: 'Произошла ошибка. Повторите попытку',
      codeInvalid: 'Неверный код или срок действия истёк',
      codeExpired: 'Срок действия кода истёк. Запросите новый',
      telegram:
        'Не удалось отправить код в Telegram. Проверьте, что аккаунт привязан к Telegram, или обратитесь к администратору',
      sessionLost: 'Сессия истекла. Войдите заново',
      tooManyWithTime: 'Слишком много попыток. Повторите через {mins} мин',
    },
  },
};

type Tx = (typeof T)['uz'];
type ErrKey = keyof Tx['errors'];

// =====================================================
// YORDAMCHILAR
// =====================================================

const readEmail = (): string => {
  try {
    return localStorage.getItem(LS_EMAIL) || '';
  } catch {
    return '';
  }
};

// ✅ XSS himoyasi — < > ni olib tashlash
const sanitizeEmail = (input: string): string =>
  input.trim().replace(/[<>]/g, '').slice(0, 255).toLowerCase();

// ✅ Faqat raqamlarni qoldirish — SQL/NoSQL injection dan himoya
const sanitizeCode = (input: string): string => input.replace(/\D/g, '').slice(0, 6);

const EMAIL_RE = /^\S+@\S+\.\S+$/;

const maskEmail = (value: string): string => {
  const [user, domain] = value.split('@');
  if (!domain) return value;
  const hidden = Math.max(1, Math.min(5, user.length - 2));
  return `${user.slice(0, 2)}${'•'.repeat(hidden)}@${domain}`;
};

const fmt = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

interface PostResult {
  res: Response;
  data: any;
  retryAfter?: number;
}

async function post(path: string, body: unknown): Promise<PostResult> {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    /* matn javobi */
  }

  let retryAfter: number | undefined;
  if (res.status === 429) {
    const headerVal = res.headers.get('Retry-After');
    if (headerVal) retryAfter = parseInt(headerVal, 10);
    else if (typeof data.retryAfter === 'number') retryAfter = data.retryAfter;
  }

  return { res, data, retryAfter };
}

const passwordScore = (p: string): number => {
  let score = 0;
  if (p.length >= 8) score++;
  if (p.length >= 12) score++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p)) score++;
  if (/[^A-Za-z0-9]/.test(p)) score++;
  return score;
};

function useCountdown() {
  const [left, setLeft] = useState(0);
  const endRef = useRef(0);

  const start = useCallback((seconds: number) => {
    endRef.current = Date.now() + seconds * 1000;
    setLeft(seconds);
  }, []);

  const stop = useCallback(() => {
    endRef.current = 0;
    setLeft(0);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!endRef.current) return;
      const remaining = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1000));
      setLeft((prev) => (prev === remaining ? prev : remaining));
      if (remaining === 0) endRef.current = 0;
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  return { left, start, stop };
}

// =====================================================
// ANIMATSIYA VARIANTLARI VA CSS
// =====================================================

const slide: Variants = {
  enter: (d: number) => ({ opacity: 0, x: d * 28 }),
  center: { opacity: 1, x: 0 },
  exit: (d: number) => ({ opacity: 0, x: d * -28 }),
};

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};

const LP_CSS = `
@keyframes lp-float-a { 0%,100% { transform: translate3d(0,0,0) scale(1); } 50% { transform: translate3d(70px,-50px,0) scale(1.12); } }
@keyframes lp-float-b { 0%,100% { transform: translate3d(0,0,0) scale(1); } 50% { transform: translate3d(-80px,60px,0) scale(1.08); } }
@keyframes lp-float-c { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(40px,40px,0); } }
@keyframes lp-spin { to { transform: rotate(360deg); } }
@keyframes lp-spin-rev { to { transform: rotate(-360deg); } }
@keyframes lp-ping { 0% { transform: scale(0.7); opacity: 0.7; } 100% { transform: scale(2.2); opacity: 0; } }
.lp-orb { position: absolute; border-radius: 9999px; pointer-events: none; will-change: transform; }
.lp-orb-a { animation: lp-float-a 18s ease-in-out infinite; }
.lp-orb-b { animation: lp-float-b 24s ease-in-out infinite; }
.lp-orb-c { animation: lp-float-c 20s ease-in-out infinite; }
.lp-ring-a { animation: lp-spin 60s linear infinite; }
.lp-ring-b { animation: lp-spin-rev 90s linear infinite; }
.lp-ping { animation: lp-ping 2.4s cubic-bezier(0,0,0.2,1) infinite; }
@keyframes lp-grain { 0%,100% { transform: translate(0,0); } 20% { transform: translate(-3%,2%); } 40% { transform: translate(2%,-3%); } 60% { transform: translate(-2%,-1%); } 80% { transform: translate(3%,3%); } }
@keyframes lp-sweep { 0% { transform: translateX(-120%) skewX(-18deg); } 100% { transform: translateX(260%) skewX(-18deg); } }
.lp-grain { animation: lp-grain 1.2s steps(4) infinite; }
.lp-sweep { animation: lp-sweep 7s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .lp-orb, .lp-ring-a, .lp-ring-b, .lp-ping, .lp-grain, .lp-sweep { animation: none !important; }
}
`;

// =====================================================
// FON
// =====================================================

// Film donadorligi (SVG shovqin) — video siqilish izlarini yashiradi
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

function BgVideo({ bg }: { bg: BgId }) {
  const urls = bg === 'off' ? [] : BG_SOURCES[bg];
  const [idx, setIdx] = useState(0);
  const [ready, setReady] = useState(false);

  // Fon almashganda boshidan
  useEffect(() => {
    setIdx(0);
    setReady(false);
  }, [bg]);

  const src = urls[idx];
  if (!src) return null;

  return (
    <video
      key={src}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[1400ms] ease-out ${
        ready ? 'opacity-45' : 'opacity-0'
      }`}
      src={src}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      onCanPlay={() => setReady(true)}
      onError={() => {
        setReady(false);
        setIdx((i) => i + 1); // keyingi manzil; tugasa — faqat animatsion fon qoladi
      }}
    />
  );
}

function BgPicker({ value, onChange, lang }: { value: BgId; onChange: (v: BgId) => void; lang: Lang }) {
  return (
    <div className="glass fixed bottom-5 left-5 z-30 hidden items-center gap-1 rounded-2xl p-1 sm:flex">
      <span className="px-2 text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
        {lang === 'ru' ? 'Фон' : 'Fon'}
      </span>
      {BG_IDS.map((id) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={active}
            className={`relative rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition-colors ${
              active ? 'text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId="bg-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-xl bg-white/10 ring-1 ring-white/15"
              />
            )}
            <span className="relative z-10">{BG_LABELS[lang][id]}</span>
          </button>
        );
      })}
    </div>
  );
}

function LoginBackground({ lowPower, bg }: { lowPower: boolean; bg: BgId }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const useVideo = !lowPower && bg !== 'off' && !slowNetwork();

  useEffect(() => {
    if (lowPower) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const mouse = { x: -9999, y: -9999 };
    let w = 0;
    let h = 0;
    let raf = 0;
    let running = true;

    type Node = { x: number; y: number; vx: number; vy: number; r: number };
    let nodes: Node[] = [];

    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(70, Math.floor((w * h) / 20000));
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        r: Math.random() * 1.4 + 0.6,
      }));
    };

    const LINK = 130;

    const draw = () => {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < nodes.length; i++) {
        const p = nodes[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;

        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dm = Math.hypot(dx, dy);
        if (dm > 0 && dm < 140) {
          p.x += (dx / dm) * 0.7;
          p.y += (dy / dm) * 0.7;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,120,130,0.55)';
        ctx.fill();

        for (let j = i + 1; j < nodes.length; j++) {
          const q = nodes[j];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < LINK) {
            ctx.strokeStyle = `rgba(255,60,75,${(1 - d / LINK) * 0.22})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };

    const onMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };
    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running) {
        running = true;
        raf = requestAnimationFrame(draw);
      }
    };

    resize();
    raf = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove);
    document.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [lowPower]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-[#07080b] via-[#0b0709] to-[#1a0a0d]" />

      {useVideo && (
        <>
          <BgVideo bg={bg} />
          {/* Brend rangiga moslash: qizil tus + chetlarni qoraytirish */}
          <div className="absolute inset-0 bg-[#ff2b3a]/[0.10] mix-blend-color" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#07080b]/75 via-[#07080b]/35 to-[#07080b]/90" />
          <div
            className="absolute inset-0"
            style={{ background: 'radial-gradient(ellipse at 60% 40%, transparent 30%, rgba(7,8,11,0.85) 100%)' }}
          />
        </>
      )}

      {/* Ustidan o'tuvchi yorug'lik chizig'i */}
      {!lowPower && (
        <div className="absolute inset-0 overflow-hidden opacity-40">
          <div className="lp-sweep absolute -top-1/4 h-[150%] w-1/4 bg-gradient-to-r from-transparent via-white/[0.06] to-transparent" />
        </div>
      )}

      <div
        className="lp-orb lp-orb-a -left-40 -top-40 h-[620px] w-[620px]"
        style={{ background: 'radial-gradient(circle, rgba(255,43,58,0.30), transparent 65%)' }}
      />
      <div
        className="lp-orb lp-orb-b -bottom-52 right-[-120px] h-[680px] w-[680px]"
        style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.22), transparent 65%)' }}
      />
      <div
        className="lp-orb lp-orb-c left-1/3 top-1/2 h-[420px] w-[420px]"
        style={{ background: 'radial-gradient(circle, rgba(255,43,58,0.12), transparent 65%)' }}
      />

      <div
        className="absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage: 'radial-gradient(ellipse at center, #000 25%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, #000 25%, transparent 75%)',
        }}
      />

      {!lowPower && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(520px circle at var(--mx, 70%) var(--my, 35%), rgba(255,43,58,0.10), transparent 60%)',
          }}
        />
      )}

      {!lowPower && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />}

      {/* Film donadorligi */}
      {!lowPower && (
        <div
          className="lp-grain absolute -inset-[10%] opacity-[0.07] mix-blend-overlay"
          style={{ backgroundImage: GRAIN }}
        />
      )}

      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#07080b] to-transparent" />
    </div>
  );
}

// =====================================================
// KICHIK KOMPONENTLAR
// =====================================================

function LangSwitch({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const options: { id: Lang; label: string }[] = [
    { id: 'uz', label: "O'zbekcha" },
    { id: 'ru', label: 'Русский' },
  ];

  return (
    <div role="group" aria-label="Language" className="glass flex rounded-2xl p-1">
      {options.map((o) => {
        const active = lang === o.id;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => setLang(o.id)}
            aria-pressed={active}
            className={`relative rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors ${
              active ? 'text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId="lang-pill"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#ff2b3a] to-[#b00410] shadow-[0_8px_24px_-8px_rgba(255,43,58,0.8)]"
              />
            )}
            <span className="relative z-10">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="mb-7 flex items-center gap-2">
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="flex flex-1 items-center gap-2 last:flex-none">
            <div className="flex items-center gap-2">
              <motion.span
                animate={{ scale: active ? 1.12 : 1 }}
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black transition-colors ${
                  done
                    ? 'bg-emerald-500 text-white'
                    : active
                      ? 'bg-[#ff2b3a] text-white shadow-[0_0_0_4px_rgba(255,43,58,0.2)]'
                      : 'bg-white/10 text-zinc-500'
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
              </motion.span>
              <span
                className={`hidden text-[11px] font-bold sm:block ${
                  active || done ? 'text-white' : 'text-zinc-500'
                }`}
              >
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className="relative h-0.5 flex-1 overflow-hidden rounded bg-white/10">
                <motion.div
                  className="absolute inset-y-0 left-0 bg-emerald-500"
                  initial={false}
                  animate={{ width: done ? '100%' : '0%' }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const TONES = {
  red: 'bg-[#ff2b3a]/10 text-[#ff6b75]',
  sky: 'bg-sky-500/10 text-sky-300',
  emerald: 'bg-emerald-500/10 text-emerald-400',
  amber: 'bg-amber-500/10 text-amber-300',
} as const;

function ViewHeader({
  icon: Icon,
  tone,
  title,
  subtitle,
  ping,
}: {
  icon: LucideIcon;
  tone: keyof typeof TONES;
  title: string;
  subtitle: string;
  ping?: boolean;
}) {
  return (
    <div className="mb-6">
      <div className="relative mb-4 inline-flex">
        {ping && (
          <>
            <span className="lp-ping absolute inset-0 rounded-2xl bg-sky-400/30" />
            <span
              className="lp-ping absolute inset-0 rounded-2xl bg-sky-400/20"
              style={{ animationDelay: '0.9s' }}
            />
          </>
        )}
        <motion.div
          initial={{ scale: 0.6, rotate: -12, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 20 }}
          className={`relative flex h-14 w-14 items-center justify-center rounded-2xl ${TONES[tone]}`}
        >
          <Icon className="h-7 w-7" />
        </motion.div>
      </div>
      <h2 className="text-[28px] font-black leading-tight tracking-tight text-white">{title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{subtitle}</p>
    </div>
  );
}

const BANNERS = {
  error: { cls: 'border-rose-500/30 bg-rose-500/10 text-rose-300', icon: AlertCircle },
  warn: { cls: 'border-amber-500/30 bg-amber-500/10 text-amber-200', icon: AlertCircle },
  success: { cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300', icon: CheckCircle2 },
  info: { cls: 'border-sky-500/30 bg-sky-500/10 text-sky-200', icon: AlertCircle },
} as const;

function Banner({ tone, children }: { tone: keyof typeof BANNERS; children: ReactNode }) {
  const b = BANNERS[tone];
  const Icon = b.icon;
  return (
    <motion.div
      role={tone === 'error' ? 'alert' : 'status'}
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className={`mb-5 flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${b.cls}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </motion.div>
  );
}

function CountdownRing({ left, total }: { left: number; total: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, left / total));
  const low = left <= 30;

  return (
    <div className="flex items-center gap-2">
      <svg width="36" height="36" viewBox="0 0 36 36" className="-rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke={low ? '#fb7185' : '#38bdf8'}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s' }}
        />
      </svg>
      <span
        className={`font-mono text-sm font-bold tabular-nums ${low ? 'text-rose-300' : 'text-sky-200'}`}
      >
        {fmt(left)}
      </span>
    </div>
  );
}

function StrengthMeter({ score, labels }: { score: number; labels: string[] }) {
  const colors = ['bg-rose-500', 'bg-rose-500', 'bg-amber-400', 'bg-lime-400', 'bg-emerald-400'];
  return (
    <div className="mt-2.5">
      <div className="flex gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className={`h-full ${colors[score]}`}
              initial={false}
              animate={{ width: i < score ? '100%' : '0%' }}
              transition={{ duration: 0.3 }}
            />
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] font-semibold text-zinc-400">{labels[score]}</p>
    </div>
  );
}

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  shakeTick: number;
  label: string;
}

function OtpInput({ value, onChange, onComplete, invalid, disabled, shakeTick, label }: OtpInputProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const controls = useAnimation();
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  useEffect(() => {
    refs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (shakeTick > 0) {
      controls.start({ x: [0, -10, 10, -7, 7, -3, 3, 0], transition: { duration: 0.45 } });
      refs.current[0]?.focus();
    }
  }, [shakeTick, controls]);

  const focusAt = (i: number) => {
    const el = refs.current[Math.max(0, Math.min(5, i))];
    el?.focus();
    el?.select();
  };

  const commit = (next: string, focusIndex: number) => {
    const clean = sanitizeCode(next); // ✅ faqat raqamlar
    onChange(clean);
    if (clean.length === 6) onComplete?.(clean);
    else focusAt(focusIndex);
  };

  const handleChange = (i: number, e: ChangeEvent<HTMLInputElement>) => {
    const raw = sanitizeCode(e.target.value);

    if (!raw) {
      const arr = [...digits];
      arr[i] = '';
      commit(arr.join(''), i);
      return;
    }

    const old = digits[i];
    const chunk = old && raw.length === 2 ? raw.replace(old, '') || raw[1] : raw;
    const at = Math.min(i, value.length);
    const arr = [...digits];
    [...chunk].forEach((ch, k) => {
      if (at + k < 6) arr[at + k] = ch;
    });
    commit(arr.join('').slice(0, 6), at + chunk.length);
  };

  const handleKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      e.preventDefault();
      const arr = [...digits];
      arr[i - 1] = '';
      onChange(arr.join(''));
      focusAt(i - 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusAt(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusAt(i + 1);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = sanitizeCode(e.clipboardData.getData('text'));
    if (!pasted) return;
    e.preventDefault();
    commit(pasted, pasted.length);
  };

  return (
    <motion.div animate={controls} className="flex justify-center">
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`${label} ${i + 1}`}
          value={digit}
          disabled={disabled}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={`mx-1 h-14 w-10 rounded-xl border bg-white/[0.04] text-center font-mono text-2xl font-bold text-white outline-none transition focus:border-[#ff2b3a] focus:bg-white/[0.07] focus:shadow-[0_0_0_4px_rgba(255,43,58,0.15)] disabled:opacity-60 sm:mx-1.5 sm:w-12 ${
            i === 2 ? 'mr-2.5 sm:mr-3.5' : ''
          } ${invalid ? 'border-rose-500/70' : digit ? 'border-white/25' : 'border-white/10'}`}
        />
      ))}
    </motion.div>
  );
}

interface PasswordFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  show: boolean;
  onToggle: () => void;
  placeholder: string;
  invalid?: boolean;
  autoComplete: string;
  showLabel: string;
  hideLabel: string;
  autoFocus?: boolean;
  onKey?: (e: KeyboardEvent<HTMLInputElement>) => void;
}

function PasswordField(p: PasswordFieldProps) {
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-zinc-500" />
      <input
        id={p.id}
        type={p.show ? 'text' : 'password'}
        autoComplete={p.autoComplete}
        autoFocus={p.autoFocus}
        placeholder={p.placeholder}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        onKeyUp={p.onKey}
        onKeyDown={p.onKey}
        className={`input py-3.5 pl-12 pr-12 ${p.invalid ? 'border-rose-500/60' : ''}`}
      />
      <button
        type="button"
        onClick={p.onToggle}
        aria-label={p.show ? p.hideLabel : p.showLabel}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-zinc-500 hover:text-white"
      >
        {p.show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
      </button>
    </div>
  );
}

const FEATURE_ICONS: LucideIcon[] = [Users, ClipboardList, Newspaper, MessageSquare];

// =====================================================
// SAHIFA
// =====================================================

export default function LoginPage({ onLogin }: LoginPageProps) {
  const { lang, setLang } = useLang();
  const t: Tx = T[lang];
  const navigate = useNavigate();

  const reduced = useReducedMotion();
  const lowPower = !!reduced || (navigator.hardwareConcurrency ?? 4) <= 2;
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:';

  const [view, setView] = useState<View>('login');
  const [dir, setDir] = useState(1);

  // Fon tanlovi (brauzerda eslab qolinadi)
  const [bg, setBg] = useState<BgId>(readBg);
  const changeBg = (v: BgId) => {
    setBg(v);
    try {
      localStorage.setItem(LS_BG, v);
    } catch {
      /* jim */
    }
  };

  // umumiy
  const [errKey, setErrKey] = useState<ErrKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'warn' | 'info'>('success');
  const [loading, setLoading] = useState(false);

  // kirish
  const [email, setEmail] = useState(readEmail);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(() => readEmail() !== '');
  const [showPass, setShowPass] = useState(false);
  const [caps, setCaps] = useState(false);
  const [emailErr, setEmailErr] = useState(false);
  const [passErr, setPassErr] = useState(false);

  // 2FA
  const [userId, setUserId] = useState('');
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState(false);
  const [shakeTick, setShakeTick] = useState(0);
  const [userName, setUserName] = useState('');
  const codeTimer = useCountdown();
  const resendTimer = useCountdown();

  // parolni tiklash
  const [fEmail, setFEmail] = useState('');
  const [fCode, setFCode] = useState('');
  const [fTicket, setFTicket] = useState(''); // ✅ YANGI
  const [fPass, setFPass] = useState('');
  const [fPass2, setFPass2] = useState('');
  const [fShow, setFShow] = useState(false);
  const [fTouched, setFTouched] = useState(false);
  const resetCodeTimer = useCountdown(); // ✅ YANGI — reset kod uchun

  const credsRef = useRef<{ email: string; password: string } | null>(null);
  const busyRef = useRef(false);
  const finishTimer = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    document.title = t.pageTitle;
  }, [t.pageTitle]);

  useEffect(
    () => () => {
      if (finishTimer.current) window.clearTimeout(finishTimer.current);
      cancelAnimationFrame(rafRef.current);
      credsRef.current = null;
    },
    [],
  );

  const go = (next: View, d = 1) => {
    setDir(d);
    setView(next);
    setErrKey(null);
    setNotice(null);
    setEmailErr(false);
    setPassErr(false);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (lowPower || rafRef.current) return;
    const { clientX, clientY } = e;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      rootRef.current?.style.setProperty('--mx', `${clientX}px`);
      rootRef.current?.style.setProperty('--my', `${clientY}px`);
    });
  };

  const onPassKey = (e: KeyboardEvent<HTMLInputElement>) => {
    setCaps(e.getModifierState('CapsLock'));
  };

  // ---------------------------------------------------- KIRISH
  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const cleanEmail = sanitizeEmail(email);
    const okEmail = EMAIL_RE.test(cleanEmail);
    const okPass = password.length > 0;
    setEmailErr(!okEmail);
    setPassErr(!okPass);
    setErrKey(null);
    setNotice(null);
    if (!okEmail || !okPass) return;

    setLoading(true);
    try {
      const { res, data, retryAfter } = await post('/auth/login', {
        email: cleanEmail,
        password,
      });

      if (!res.ok) {
        if (res.status === 429) {
          const mins = retryAfter ? Math.ceil(retryAfter / 60) : null;
          if (mins) {
            setErrKey('tooMany');
            setNotice(t.errors.tooManyWithTime.replace('{mins}', String(mins)));
            setNoticeTone('warn');
          } else {
            setErrKey('tooMany');
          }
          return;
        }

        setErrKey(
          res.status === 401
            ? 'invalid'
            : res.status === 400
              ? 'telegram'
              : 'generic',
        );
        return;
      }

      credsRef.current = { email: cleanEmail, password };
      setEmail(cleanEmail);
      setPassword('');
      setUserId(String(data.userId));
      setCode('');
      setCodeErr(false);
      codeTimer.start(CODE_TTL);
      resendTimer.start(RESEND_COOLDOWN);

      try {
        if (remember) localStorage.setItem(LS_EMAIL, cleanEmail);
        else localStorage.removeItem(LS_EMAIL);
      } catch {
        /* ignore */
      }

      go('code', 1);
    } catch {
      setErrKey('network');
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------- 2FA
  const leaveCode = (to: View = 'login') => {
    credsRef.current = null;
    codeTimer.stop();
    resendTimer.stop();
    setCode('');
    setCodeErr(false);
    go(to, -1);
  };

  const verify = async (value: string) => {
    if (busyRef.current || value.length !== 6) return;

    if (codeTimer.left === 0) {
      setErrKey('codeExpired');
      return;
    }

    busyRef.current = true;
    setLoading(true);
    setErrKey(null);
    setCodeErr(false);
    setNotice(null);
    setNoticeTone('success');

    try {
      const { res, data, retryAfter } = await post('/auth/verify-code', {
        userId,
        code: value,
      });

      if (res.ok) {
        try {
          localStorage.setItem('admin_user', JSON.stringify(data));
        } catch {
          /* ignore */
        }
        setUserName(String(data.name || ''));
        credsRef.current = null;
        codeTimer.stop();
        resendTimer.stop();
        go('success', 1);
        finishTimer.current = window.setTimeout(() => {
          onLogin?.();
          navigate('/');
        }, REDIRECT_DELAY);
        return;
      }

      if (res.status === 429) {
        const mins = retryAfter ? Math.ceil(retryAfter / 60) : null;
        leaveCode('login');
        setErrKey('tooMany');
        if (mins) {
          setNotice(t.errors.tooManyWithTime.replace('{mins}', String(mins)));
          setNoticeTone('warn');
        }
        return;
      }

      if (res.status === 400) {
        setErrKey('codeInvalid');
        setCodeErr(true);
        setShakeTick((n) => n + 1);
        setCode('');
        return;
      }

      setErrKey('generic');
    } catch {
      setErrKey('network');
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  };

  const resend = async () => {
    if (resendTimer.left > 0 || loading) return;

    const creds = credsRef.current;
    if (!creds) {
      go('login', -1);
      setErrKey('sessionLost');
      return;
    }

    setLoading(true);
    setErrKey(null);
    setNotice(null);
    setNoticeTone('success');

    try {
      const { res, data, retryAfter } = await post('/auth/login', creds);

      if (!res.ok) {
        if (res.status === 401) {
          leaveCode('login');
          setErrKey('sessionLost');
        } else if (res.status === 429) {
          const mins = retryAfter ? Math.ceil(retryAfter / 60) : null;
          if (mins) {
            setErrKey('tooMany');
            setNotice(t.errors.tooManyWithTime.replace('{mins}', String(mins)));
            setNoticeTone('warn');
          } else {
            setErrKey('tooMany');
          }
        } else {
          setErrKey(res.status === 400 ? 'telegram' : 'generic');
        }
        return;
      }

      setUserId(String(data.userId));
      setCode('');
      setCodeErr(false);
      codeTimer.start(CODE_TTL);
      resendTimer.start(RESEND_COOLDOWN);
      setNotice(t.resent);
      setNoticeTone('success');
    } catch {
      setErrKey('network');
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------- PAROLNI TIKLASH
  const openForgot = () => {
    setFEmail(email);
    go('forgot-email', 1);
  };

  const sendForgot = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const clean = sanitizeEmail(fEmail);
    if (!EMAIL_RE.test(clean)) {
      setEmailErr(true);
      return;
    }

    setEmailErr(false);
    setErrKey(null);
    setNotice(null);
    setLoading(true);

    try {
      const { res, retryAfter } = await post('/auth/forgot-password', { email: clean });

      if (res.ok) {
        setFEmail(clean);
        setFCode('');
        setFTicket('');
        setFPass('');
        setFPass2('');
        setFTouched(false);
        resetCodeTimer.start(600); // 10 daqiqa
        go('forgot-code', 1); // ✅ YANGI: kod kiritish sahifasiga
        setNotice(t.forgotSentNote);
        setNoticeTone('info');
      } else if (res.status === 429) {
        const mins = retryAfter ? Math.ceil(retryAfter / 60) : null;
        setErrKey('tooMany');
        if (mins) {
          setNotice(t.errors.tooManyWithTime.replace('{mins}', String(mins)));
          setNoticeTone('warn');
        }
      } else {
        setErrKey('generic');
      }
    } catch {
      setErrKey('network');
    } finally {
      setLoading(false);
    }
  };

  // ✅ YANGI: Reset kodni tekshirish
  const verifyResetCode = async (value: string) => {
    if (busyRef.current || value.length !== 6) return;

    busyRef.current = true;
    setLoading(true);
    setErrKey(null);
    setNotice(null);
    setNoticeTone('success');

    try {
      const { res, data, retryAfter } = await post('/auth/verify-reset-code', {
        email: fEmail,
        code: value,
      });

      if (res.ok) {
        // Kod to'g'ri — ticket saqlaymiz
        setFTicket(data.ticket);
        setFCode('');
        setErrKey(null);
        resetCodeTimer.stop();
        go('forgot-reset', 1); // Yangi parol oynasiga
        return;
      }

      if (res.status === 429) {
        const mins = retryAfter ? Math.ceil(retryAfter / 60) : null;
        go('forgot-email', -1);
        setErrKey('tooMany');
        if (mins) {
          setNotice(t.errors.tooManyWithTime.replace('{mins}', String(mins)));
          setNoticeTone('warn');
        }
        return;
      }

      if (res.status === 400) {
        setErrKey('codeInvalid');
        setShakeTick((n) => n + 1);
        setFCode('');
        return;
      }

      setErrKey('generic');
    } catch {
      setErrKey('network');
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  };

  // ✅ YANGILANGAN: doReset endi ticket yuboradi
  const doReset = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setFTouched(true);
    if (fPass.length < 8 || fPass !== fPass2) return;

    setLoading(true);
    setErrKey(null);

    try {
      const { res, retryAfter } = await post('/auth/reset-password', {
        ticket: fTicket, // ✅ Endi code emas, ticket
        newPassword: fPass,
      });

      if (res.ok) {
        setEmail(fEmail);
        setPassword('');
        setFCode('');
        setFTicket('');
        setFPass('');
        setFPass2('');
        go('login', -1);
        setNotice(t.resetSuccess);
        setNoticeTone('success');
        return;
      }

      if (res.status === 429) {
        const mins = retryAfter ? Math.ceil(retryAfter / 60) : null;
        go('forgot-email', -1);
        setErrKey('tooMany');
        if (mins) {
          setNotice(t.errors.tooManyWithTime.replace('{mins}', String(mins)));
          setNoticeTone('warn');
        }
        return;
      }

      // Ticket yaroqsiz bo'lsa — boshidan boshlash
      if (res.status === 400) {
        go('forgot-email', -1);
        setErrKey('codeInvalid');
        return;
      }

      setErrKey('generic');
    } catch {
      setErrKey('network');
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------- KO'RINISH
  const isForgot = view === 'forgot-email' || view === 'forgot-code' || view === 'forgot-reset';
  // ✅ YANGI: 4 ta step (Email → Kod → Yangi parol → Tayyor)
  const stepLabels = isForgot
    ? [t.stepEmail, t.stepCode, t.stepReset, t.stepDone]
    : [t.stepLogin, t.stepCode, t.stepDone];

  const stepCurrent =
    view === 'login' || view === 'forgot-email'
      ? 0
      : view === 'code' || view === 'forgot-code'
        ? 1
        : view === 'forgot-reset'
          ? 2
          : 3;

  const expired = view === 'code' && codeTimer.left === 0;
  const resetCodeExpired = view === 'forgot-code' && resetCodeTimer.left === 0; // ✅ YANGI
  const resendBusy = resendTimer.left > 0;
  const fScore = passwordScore(fPass);
  const fMismatch = fTouched && fPass2.length > 0 && fPass !== fPass2;
  const fShort = fTouched && fPass.length > 0 && fPass.length < 8;
  // ✅ YANGILANGAN: canReset endi ticket ni ham tekshiradi
  const canReset = fPass.length >= 8 && fPass === fPass2 && !!fTicket;

  const primaryBtn = 'btn btn-primary mt-2 w-full py-4 text-[15px] disabled:cursor-not-allowed';

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={rootRef}
        onPointerMove={onPointerMove}
        className="relative min-h-screen overflow-hidden bg-[#07080b] text-white"
      >
        <style>{LP_CSS}</style>

        <LoginBackground lowPower={lowPower} bg={bg} />
        {!lowPower && <BgPicker value={bg} onChange={changeBg} lang={lang} />}

        {SHOW_SNOW && !lowPower && (
          <div className="pointer-events-none fixed inset-0 z-[5]">
            <Snowfall />
          </div>
        )}

        {/* ---------- SARLAVHA ---------- */}
        <header className="relative z-20 flex items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff2b3a] to-[#9d0410] shadow-[0_14px_40px_-10px_rgba(255,43,58,0.8)]">
              <ShieldCheck className="h-6 w-6 text-white" />
            </div>
            <div className="leading-tight">
              <p className="text-lg font-black tracking-tight text-white">Mobiuz</p>
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-500">
                {t.brandSub}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {secure && (
              <span className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-300 sm:inline-flex">
                <Lock className="h-3 w-3" />
                {t.secure}
              </span>
            )}
            <LangSwitch lang={lang} setLang={setLang} />
          </div>
        </header>

        {/* ---------- ASOSIY ---------- */}
        <main className="relative z-10 mx-auto grid w-full max-w-[1280px] items-center gap-10 px-5 pb-14 pt-2 sm:px-8 lg:min-h-[calc(100vh-96px)] lg:grid-cols-[1.1fr_480px] lg:gap-16 lg:px-12">
          {/* ----- chap: tanishtiruv ----- */}
          <section className="relative hidden lg:block">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-28 -top-24 hidden h-[460px] w-[460px] opacity-60 xl:block"
            >
              <svg viewBox="0 0 400 400" className="h-full w-full">
                <circle cx="200" cy="200" r="190" fill="none" stroke="rgba(255,255,255,0.06)" />
                <g className="lp-ring-a" style={{ transformOrigin: '200px 200px' }}>
                  <circle
                    cx="200"
                    cy="200"
                    r="160"
                    fill="none"
                    stroke="rgba(255,60,75,0.5)"
                    strokeWidth="1.5"
                    strokeDasharray="3 14"
                  />
                </g>
                <g className="lp-ring-b" style={{ transformOrigin: '200px 200px' }}>
                  <circle
                    cx="200"
                    cy="200"
                    r="125"
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1"
                    strokeDasharray="1 10"
                  />
                  <circle cx="325" cy="200" r="4" fill="#ff2b3a" />
                </g>
                <g className="lp-ring-a" style={{ transformOrigin: '200px 200px' }}>
                  <circle cx="200" cy="40" r="3" fill="rgba(255,255,255,0.7)" />
                </g>
              </svg>
            </div>

            <motion.div
              initial="hidden"
              animate="show"
              variants={{ show: { transition: { staggerChildren: 0.08 } } }}
              className="relative"
            >
              <motion.div
                variants={fadeUp}
                className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-zinc-300 backdrop-blur"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#ff6b75]" />
                {t.badge}
              </motion.div>

              <motion.h1
                variants={fadeUp}
                className="max-w-2xl text-[52px] font-black leading-[1.04] tracking-tight xl:text-[68px]"
              >
                <span className="bg-gradient-to-r from-white via-[#ffc2c6] to-[#ff2b3a] bg-clip-text text-transparent">
                  {t.headline}
                </span>
              </motion.h1>

              <motion.p variants={fadeUp} className="mt-6 max-w-lg text-base leading-relaxed text-zinc-400">
                {t.sub}
              </motion.p>

              <motion.div variants={fadeUp} className="mt-10 grid max-w-xl grid-cols-2 gap-3">
                {t.features.map((f, i) => {
                  const Icon = FEATURE_ICONS[i];
                  return (
                    <motion.div
                      key={f.title}
                      whileHover={{ y: -3 }}
                      className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur transition-colors hover:border-[#ff2b3a]/40 hover:bg-white/[0.06]"
                    >
                      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff2b3a]/10 text-[#ff6b75]">
                        <Icon className="h-[18px] w-[18px]" />
                      </div>
                      <p className="text-sm font-extrabold text-white">{f.title}</p>
                      <p className="mt-0.5 text-xs text-zinc-500">{f.text}</p>
                    </motion.div>
                  );
                })}
              </motion.div>

              <motion.ul variants={fadeUp} className="mt-8 space-y-2.5">
                {t.assurance.map((line) => (
                  <li key={line} className="flex items-center gap-2.5 text-sm text-zinc-400">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                    {line}
                  </li>
                ))}
              </motion.ul>
            </motion.div>

            <p className="mt-12 text-xs text-zinc-600">© {new Date().getFullYear()} Mobiuz</p>
          </section>

          {/* ----- o'ng: kirish kartasi ----- */}
          <section className="mx-auto w-full max-w-[460px] lg:max-w-none">
            <div className="relative">
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-10 rounded-[56px] bg-[radial-gradient(closest-side,rgba(255,43,58,0.28),transparent)] blur-2xl"
              />
              <div
                aria-hidden
                className="absolute -inset-px rounded-[34px] bg-gradient-to-br from-[#ff2b3a]/60 via-white/[0.06] to-[#7c3aed]/35 opacity-80"
              />
              <div className="glass relative overflow-hidden rounded-[32px] p-7 sm:p-9">
                <Stepper steps={stepLabels} current={stepCurrent} />

                <AnimatePresence mode="wait" custom={dir} initial={false}>
                  {/* ================= KIRISH ================= */}
                  {view === 'login' && (
                    <motion.div
                      key="login"
                      custom={dir}
                      variants={slide}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28 }}
                    >
                      <ViewHeader icon={Lock} tone="red" title={t.title} subtitle={t.subtitle} />

                      {notice && <Banner tone={noticeTone}>{notice}</Banner>}
                      {errKey && <Banner tone="error">{t.errors[errKey]}</Banner>}

                      <form onSubmit={handleLogin} className="space-y-5" noValidate>
                        <div>
                          <label className="label" htmlFor="email">
                            {t.email}
                          </label>
                          <div className="relative">
                            <Mail className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-zinc-500" />
                            <input
                              id="email"
                              type="email"
                              autoComplete="username"
                              autoFocus={!email}
                              placeholder={t.emailPh}
                              value={email}
                              onChange={(e) => {
                                setEmail(e.target.value);
                                if (emailErr) setEmailErr(false);
                              }}
                              className={`input py-3.5 pl-12 ${emailErr ? 'border-rose-500/60' : ''}`}
                            />
                          </div>
                          {emailErr && (
                            <p className="mt-2 text-xs font-semibold text-rose-400">{t.emailInvalid}</p>
                          )}
                        </div>

                        <div>
                          <label className="label" htmlFor="password">
                            {t.password}
                          </label>
                          <PasswordField
                            id="password"
                            value={password}
                            onChange={(v) => {
                              setPassword(v);
                              if (passErr) setPassErr(false);
                            }}
                            show={showPass}
                            onToggle={() => setShowPass((v) => !v)}
                            placeholder="••••••••"
                            invalid={passErr}
                            autoComplete="current-password"
                            autoFocus={!!email}
                            showLabel={t.showPass}
                            hideLabel={t.hidePass}
                            onKey={onPassKey}
                          />
                          {passErr && (
                            <p className="mt-2 text-xs font-semibold text-rose-400">{t.passEmpty}</p>
                          )}
                          {caps && (
                            <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                              <ArrowUp className="h-3.5 w-3.5" /> {t.caps}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={remember}
                            onClick={() => setRemember((v) => !v)}
                            className="flex items-center gap-2.5 text-[13px] font-semibold text-zinc-400 transition-colors hover:text-white"
                          >
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-md border transition-all ${
                                remember ? 'border-[#ff2b3a] bg-[#ff2b3a]' : 'border-white/20 bg-white/5'
                              }`}
                            >
                              {remember && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                            </span>
                            {t.remember}
                          </button>

                          <button
                            type="button"
                            onClick={openForgot}
                            className="flex items-center gap-1.5 text-[13px] font-semibold text-[#ff6b75] hover:text-[#ff9aa1]"
                          >
                            <HelpCircle className="h-3.5 w-3.5" /> {t.forgot}
                          </button>
                        </div>

                        <button type="submit" disabled={loading} className={primaryBtn}>
                          {loading ? (
                            <>
                              <Loader2 className="h-5 w-5 animate-spin" /> {t.submitting}
                            </>
                          ) : (
                            <>
                              {t.submit} <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </button>
                      </form>
                    </motion.div>
                  )}

                  {/* ================= 2FA KOD ================= */}
                  {view === 'code' && (
                    <motion.div
                      key="code"
                      custom={dir}
                      variants={slide}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28 }}
                    >
                      <ViewHeader icon={Send} tone="sky" title={t.codeTitle} subtitle={t.codeSub} ping />

                      <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">{maskEmail(email)}</p>
                          <p className="mt-0.5 text-[11px] text-zinc-500">{t.expiresIn}</p>
                        </div>
                        <CountdownRing left={codeTimer.left} total={CODE_TTL} />
                      </div>

                      {notice && <Banner tone={noticeTone}>{notice}</Banner>}
                      {expired && !errKey && <Banner tone="warn">{t.errors.codeExpired}</Banner>}
                      {errKey && <Banner tone="error">{t.errors[errKey]}</Banner>}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void verify(code);
                        }}
                        className="space-y-5"
                      >
                        <OtpInput
                          value={code}
                          onChange={(v) => {
                            setCode(v);
                            if (codeErr) setCodeErr(false);
                            if (errKey === 'codeInvalid') setErrKey(null);
                          }}
                          onComplete={(v) => void verify(v)}
                          invalid={codeErr}
                          disabled={loading || expired}
                          shakeTick={shakeTick}
                          label={t.codeLabel}
                        />

                        <button
                          type="submit"
                          disabled={loading || code.length !== 6 || expired}
                          className={primaryBtn}
                        >
                          {loading ? (
                            <>
                              <Loader2 className="h-5 w-5 animate-spin" /> {t.verifying}
                            </>
                          ) : (
                            <>
                              {t.verify} <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </button>

                        <div className="flex items-center justify-between gap-3 text-[13px]">
                          <button
                            type="button"
                            onClick={resend}
                            disabled={resendBusy || loading}
                            className="flex items-center gap-1.5 font-semibold text-sky-300 transition-colors hover:text-sky-200 disabled:cursor-not-allowed disabled:text-zinc-600"
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                            {resendBusy
                              ? t.resendIn.replace('{s}', String(resendTimer.left))
                              : t.resend}
                          </button>

                          <a
                            href={`https://t.me/${BOT_USERNAME}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-zinc-400 hover:text-white"
                          >
                            {t.openTelegram}
                          </a>
                        </div>

                        <p className="text-center text-[11px] text-zinc-600">{t.codeHint}</p>

                        <button
                          type="button"
                          onClick={() => leaveCode('login')}
                          className="flex w-full items-center justify-center gap-1.5 pt-1 text-sm font-semibold text-zinc-400 hover:text-white"
                        >
                          <ArrowLeft className="h-4 w-4" /> {t.backToLogin}
                        </button>
                      </form>
                    </motion.div>
                  )}

                  {/* ================= TIKLASH: EMAIL ================= */}
                  {view === 'forgot-email' && (
                    <motion.div
                      key="forgot-email"
                      custom={dir}
                      variants={slide}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28 }}
                    >
                      <ViewHeader icon={HelpCircle} tone="amber" title={t.forgotTitle} subtitle={t.forgotSub} />

                      {notice && <Banner tone={noticeTone}>{notice}</Banner>}
                      {errKey && <Banner tone="error">{t.errors[errKey]}</Banner>}

                      <form onSubmit={sendForgot} className="space-y-5" noValidate>
                        <div>
                          <label className="label" htmlFor="forgot-email">
                            {t.email}
                          </label>
                          <div className="relative">
                            <Mail className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-zinc-500" />
                            <input
                              id="forgot-email"
                              type="email"
                              autoComplete="username"
                              autoFocus
                              placeholder={t.emailPh}
                              value={fEmail}
                              onChange={(e) => {
                                setFEmail(e.target.value);
                                if (emailErr) setEmailErr(false);
                              }}
                              className={`input py-3.5 pl-12 ${emailErr ? 'border-rose-500/60' : ''}`}
                            />
                          </div>
                          {emailErr && (
                            <p className="mt-2 text-xs font-semibold text-rose-400">{t.emailInvalid}</p>
                          )}
                        </div>

                        <button type="submit" disabled={loading} className={primaryBtn}>
                          {loading ? (
                            <>
                              <Loader2 className="h-5 w-5 animate-spin" /> {t.forgotSending}
                            </>
                          ) : (
                            <>
                              {t.forgotSubmit} <Send className="h-4 w-4" />
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => go('login', -1)}
                          className="flex w-full items-center justify-center gap-1.5 pt-1 text-sm font-semibold text-zinc-400 hover:text-white"
                        >
                          <ArrowLeft className="h-4 w-4" /> {t.back}
                        </button>
                      </form>
                    </motion.div>
                  )}

                  {/* ================= TIKLASH: FAQAT KOD ================= */}
                  {view === 'forgot-code' && (
                    <motion.div
                      key="forgot-code"
                      custom={dir}
                      variants={slide}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28 }}
                    >
                      <ViewHeader
                        icon={KeyRound}
                        tone="amber"
                        title={t.resetCodeTitle}
                        subtitle={t.resetCodeSub}
                      />

                      <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">{maskEmail(fEmail)}</p>
                          <p className="mt-0.5 text-[11px] text-zinc-500">{t.expiresIn}</p>
                        </div>
                        <CountdownRing left={resetCodeTimer.left} total={600} />
                      </div>

                      {notice && <Banner tone={noticeTone}>{notice}</Banner>}
                      {resetCodeExpired && !errKey && <Banner tone="warn">{t.errors.codeExpired}</Banner>}
                      {errKey && <Banner tone="error">{t.errors[errKey]}</Banner>}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void verifyResetCode(fCode);
                        }}
                        className="space-y-5"
                      >
                        <OtpInput
                          value={fCode}
                          onChange={(v) => {
                            setFCode(v);
                            if (errKey === 'codeInvalid') setErrKey(null);
                          }}
                          onComplete={(v) => void verifyResetCode(v)}
                          invalid={errKey === 'codeInvalid'}
                          disabled={loading || resetCodeExpired}
                          shakeTick={shakeTick}
                          label={t.codeLabel}
                        />

                        <button
                          type="submit"
                          disabled={loading || fCode.length !== 6 || resetCodeExpired}
                          className={primaryBtn}
                        >
                          {loading ? (
                            <>
                              <Loader2 className="h-5 w-5 animate-spin" /> {t.verifying}
                            </>
                          ) : (
                            <>
                              {t.verify} <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => go('forgot-email', -1)}
                          className="flex w-full items-center justify-center gap-1.5 pt-1 text-sm font-semibold text-zinc-400 hover:text-white"
                        >
                          <ArrowLeft className="h-4 w-4" /> {t.back}
                        </button>
                      </form>
                    </motion.div>
                  )}

                  {/* ================= TIKLASH: FAQAT YANGI PAROL ================= */}
                  {view === 'forgot-reset' && (
                    <motion.div
                      key="forgot-reset"
                      custom={dir}
                      variants={slide}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28 }}
                    >
                      <ViewHeader
                        icon={Lock}
                        tone="emerald"
                        title={t.forgotCodeTitle}
                        subtitle={t.forgotCodeSub}
                      />

                      {notice && <Banner tone={noticeTone}>{notice}</Banner>}
                      {errKey && <Banner tone="error">{t.errors[errKey]}</Banner>}

                      <form onSubmit={doReset} className="space-y-5" noValidate>
                        <div>
                          <label className="label" htmlFor="new-pass">
                            {t.newPassword}
                          </label>
                          <PasswordField
                            id="new-pass"
                            value={fPass}
                            onChange={setFPass}
                            show={fShow}
                            onToggle={() => setFShow((v) => !v)}
                            placeholder={t.passPh}
                            invalid={fShort}
                            autoComplete="new-password"
                            autoFocus
                            showLabel={t.showPass}
                            hideLabel={t.hidePass}
                          />
                          {fPass.length > 0 && <StrengthMeter score={fScore} labels={t.strength} />}
                          {fShort && (
                            <p className="mt-2 text-xs font-semibold text-rose-400">{t.passMin}</p>
                          )}
                        </div>

                        <div>
                          <label className="label" htmlFor="confirm-pass">
                            {t.confirmPassword}
                          </label>
                          <PasswordField
                            id="confirm-pass"
                            value={fPass2}
                            onChange={setFPass2}
                            show={fShow}
                            onToggle={() => setFShow((v) => !v)}
                            placeholder="••••••••"
                            invalid={fMismatch}
                            autoComplete="new-password"
                            showLabel={t.showPass}
                            hideLabel={t.hidePass}
                          />
                          {fMismatch && (
                            <p className="mt-2 text-xs font-semibold text-rose-400">{t.passMismatch}</p>
                          )}
                        </div>

                        <button type="submit" disabled={loading || !canReset} className={primaryBtn}>
                          {loading ? (
                            <>
                              <Loader2 className="h-5 w-5 animate-spin" /> {t.resetting}
                            </>
                          ) : (
                            <>
                              {t.resetBtn} <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => go('forgot-email', -1)}
                          className="flex w-full items-center justify-center gap-1.5 pt-1 text-sm font-semibold text-zinc-400 hover:text-white"
                        >
                          <ArrowLeft className="h-4 w-4" /> {t.back}
                        </button>
                      </form>
                    </motion.div>
                  )}

                  {/* ================= MUVAFFAQIYAT ================= */}
                  {view === 'success' && (
                    <motion.div
                      key="success"
                      custom={dir}
                      variants={slide}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.28 }}
                      className="py-4 text-center"
                    >
                      <svg width="104" height="104" viewBox="0 0 96 96" className="mx-auto" aria-hidden>
                        <g transform="rotate(-90 48 48)">
                          <motion.circle
                            cx="48"
                            cy="48"
                            r="40"
                            fill="none"
                            stroke="#34d399"
                            strokeWidth="4"
                            strokeLinecap="round"
                            initial={{ pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: 0.6, ease: 'easeOut' }}
                          />
                        </g>
                        <motion.path
                          d="M30 50 L43 63 L67 36"
                          fill="none"
                          stroke="#34d399"
                          strokeWidth="5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ delay: 0.45, duration: 0.4, ease: 'easeOut' }}
                        />
                      </svg>

                      <h2 className="mt-5 text-[28px] font-black tracking-tight text-white">
                        {t.successTitle}
                        {userName ? `, ${userName}` : ''}
                      </h2>
                      <p className="mt-1.5 text-sm text-zinc-400">{t.successSub}</p>

                      <div className="mx-auto mt-6 h-1 w-40 overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-300"
                          initial={{ width: '0%' }}
                          animate={{ width: '100%' }}
                          transition={{ duration: REDIRECT_DELAY / 1000, ease: 'linear' }}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <p className="mt-6 text-center text-xs text-zinc-600 lg:hidden">
              © {new Date().getFullYear()} Mobiuz
            </p>
          </section>
        </main>
      </div>
    </MotionConfig>
  );
}