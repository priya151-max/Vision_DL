import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AnalyticsData,
  API_BASE,
  EVENT_URL,
  Language,
  Page,
  PI_STATUS_URL,
  PI_STREAM_URL,
  RiskKey,
  User,
  VisionResult,
  fade,
  risks,
} from "./types";
import {
  ConfidenceGauge,
  DonutChart,
  Icon,
  LineChart,
  MiniBarChart,
  RadarChart,
  RiskBar,
  StatTrendCard,
  StatusBadge,
} from "./components";

const text: Record<Language, Record<string, string>> = {
  en: {
    dashboard: "Dashboard",
    scan: "Scan",
    history: "History",
    analytics: "Analytics",
    model: "Model",
    settings: "Settings",
    welcome: "Welcome back",
    hero: "Forest safety command center",
    piStatus: "Camera status",
    export: "Export CSV",
    dark: "Contrast mode",
    allergies: "My sensitivities",
    piOnline: "Live",
    piOffline: "Offline",
    restrictedAlert: "Unsafe product detected",
    noData: "No scans yet. Start with a product upload.",
    latest: "Latest scan",
    loginTitle: "Sign in to VisionDL",
    registerTitle: "Create account",
    name: "Name",
    email: "Email",
    password: "Password",
    login: "Sign in",
    register: "Register",
    logout: "Logout",
  },
  ta: {
    dashboard: "முகப்பு",
    scan: "ஸ்கேன்",
    history: "வரலாறு",
    analytics: "பகுப்பாய்வு",
    model: "மாதிரி",
    settings: "அமைப்புகள்",
    welcome: "மீண்டும் வரவேற்கிறோம்",
    hero: "பாதுகாப்பு கட்டுப்பாட்டு மையம்",
    piStatus: "கேமரா நிலை",
    export: "CSV ஏற்றுமதி",
    dark: "உயர் கான்ட்ராஸ்ட் முறை",
    allergies: "என் உணர்திறன்கள்",
    piOnline: "நேரலை",
    piOffline: "ஆஃப்லைன்",
    restrictedAlert: "பாதுகாப்பற்ற பொருள் கண்டறியப்பட்டது",
    noData: "இன்னும் ஸ்கேன் இல்லை. படத்தை பதிவேற்றிப் தொடங்குங்கள்.",
    latest: "சமீபத்திய ஸ்கேன்",
    loginTitle: "VisionDL-இல் உள்நுழைக",
    registerTitle: "கணக்கு உருவாக்கவும்",
    name: "பெயர்",
    email: "மின்னஞ்சல்",
    password: "கடவுச்சொல்",
    login: "உள்நுழைக",
    register: "பதிவு செய்க",
    logout: "வெளியேறு",
  },
};

const riskLabels: Record<Language, Record<RiskKey, string>> = {
  en: {
    diabetes: "Sugar",
    nut: "Nut",
    soy: "Soy",
    lactose: "Dairy",
    chemical_sensitivity: "Additives",
  },
  ta: {
    diabetes: "சர்க்கரை",
    nut: "கொட்டைகள்",
    soy: "சோயா",
    lactose: "பால்",
    chemical_sensitivity: "சேர்க்கைகள்",
  },
};

function Toast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: "error" | "success";
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onClose, 4500);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <motion.div
      initial={{ x: 220, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 220, opacity: 0 }}
      className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-2xl ${
        type === "error"
          ? "border-rose-200 bg-rose-600 text-white"
          : "border-emerald-200 bg-emerald-600 text-white"
      }`}
    >
      <Icon kind={type === "error" ? "alert" : "check"} className="h-5 w-5" />
      <span className="text-sm font-semibold">{message}</span>
    </motion.div>
  );
}

function ResultCard({
  result,
  lang,
  allergies = [],
  tone = "light",
}: {
  result: VisionResult;
  lang: Language;
  allergies?: RiskKey[];
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <motion.div
      whileHover={{ y: -4 }}
      className={`rounded-[28px] border p-6 shadow-[0_28px_70px_rgba(15,23,42,0.08)] ${
        dark
          ? "border-white/10 bg-[rgba(10,34,25,0.8)] text-white"
          : "border-[var(--panel-line)] bg-[var(--panel)] text-[var(--ink)]"
      }`}
    >
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--accent)]">
            {text[lang].latest}
          </span>
          <h3 className="text-2xl font-semibold leading-tight">{result.product}</h3>
          <p className={`mt-2 text-sm ${dark ? "text-white/60" : "text-[var(--muted)]"}`}>
            {result.timestamp ? new Date(result.timestamp).toLocaleString() : "Pending"}
          </p>
        </div>
        <StatusBadge status={result.status} lang={lang} />
      </div>

      <div className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-4">
          {risks.map((key) => (
            <RiskBar
              key={key}
              label={riskLabels[lang][key]}
              value={result.risk_scores[key]}
              isAllergy={allergies.includes(key)}
              dark={dark}
            />
          ))}
        </div>
        <div className="flex flex-col items-center justify-center gap-5">
          <RadarChart scores={result.risk_scores} dark={dark} />
          <ConfidenceGauge value={result.confidence} dark={dark} />
        </div>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <div className={`rounded-3xl border p-4 ${dark ? "border-white/10 bg-white/5" : "border-[var(--panel-line)] bg-[var(--panel-soft)]"}`}>
          <p className={`mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] ${dark ? "text-white/60" : "text-[var(--muted)]"}`}>
            <Icon kind="spark" className="h-4 w-4" /> Safety analysis
          </p>
          <ul className="space-y-2">
            {result.reasons.map((reason, index) => (
              <li key={`${reason}-${index}`} className="flex items-start gap-2 text-sm leading-6">
                <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={`rounded-3xl border p-4 ${dark ? "border-white/10 bg-white/5" : "border-[var(--panel-line)] bg-[var(--panel-soft)]"}`}>
          <p className={`mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] ${dark ? "text-white/60" : "text-[var(--muted)]"}`}>
            <Icon kind="leaf" className="h-4 w-4" /> Ingredients
          </p>
          <div className="flex flex-wrap gap-2">
            {result.ingredients && result.ingredients.length > 0 ? (
              result.ingredients.slice(0, 14).map((ingredient, index) => (
                <span
                  key={`${ingredient}-${index}`}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    dark ? "bg-white/10 text-white/90" : "bg-white text-[var(--ink-soft)] shadow-sm"
                  }`}
                >
                  {ingredient}
                </span>
              ))
            ) : (
              <span className={`text-sm ${dark ? "text-white/60" : "text-[var(--muted)]"}`}>
                Ingredients were not detected from this scan.
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function StatCard({
  icon,
  label,
  value,
  detail,
}: {
  icon: string;
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="rounded-[26px] border border-[var(--panel-line)] bg-[var(--panel)] p-6 shadow-[0_22px_70px_rgba(28,66,44,0.08)]">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
        <Icon kind={icon} className="h-6 w-6" />
      </div>
      <div className="text-3xl font-semibold text-[var(--ink)]">{value}</div>
      <div className="mt-1 text-sm font-semibold text-[var(--ink-soft)]">{label}</div>
      <div className="mt-3 text-sm text-[var(--muted)]">{detail}</div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between rounded-2xl border border-[var(--panel-line)] bg-[var(--panel-soft)] px-4 py-4 text-left"
    >
      <span className="font-semibold text-[var(--ink)]">{label}</span>
      <span className={`relative h-7 w-14 rounded-full transition ${checked ? "bg-[var(--accent)]" : "bg-[var(--line-strong)]"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${checked ? "left-8" : "left-1"}`} />
      </span>
    </button>
  );
}

function AuthScreen({
  onAuth,
  lang,
  setLang,
}: {
  onAuth: (u: User) => void;
  lang: Language;
  setLang: (l: Language) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const t = text[lang];

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const response = await fetch(`${API_BASE}/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to continue");
        return;
      }
      localStorage.setItem("visiondl-user", JSON.stringify(data.user));
      onAuth(data.user);
    } catch {
      setError("Backend connection failed. Please make sure the server is running.");
    }
  }

  return (
    <div className="min-h-screen bg-[var(--page)] text-[var(--ink)]">
      <div className="grid min-h-screen lg:grid-cols-[1.1fr_0.9fr]">
        <section className="relative overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(199,234,208,0.4),_transparent_42%),linear-gradient(135deg,#123524,#244d34_58%,#b78537_130%)] p-10 text-white lg:p-16">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22120%22 height=%22120%22 viewBox=%220 0 120 120%22%3E%3Cpath d=%22M0 60C20 42 40 42 60 60S100 78 120 60V120H0Z%22 fill=%22rgba(255,255,255,0.06)%22/%3E%3C/svg%3E')] opacity-70" />
          <div className="relative flex h-full flex-col justify-between gap-12">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/12 backdrop-blur-md">
                <Icon kind="shield" className="h-8 w-8" />
              </div>
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.22em] text-white/70">VisionDL</p>
                <h1 className="text-3xl font-semibold">Ingredient intelligence</h1>
              </div>
            </div>

            <div className="max-w-xl space-y-6">
              <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[#f6d6a6]">Forest edition</p>
              <h2 className="text-5xl font-semibold leading-tight">
                Scan food labels with a cleaner, calmer safety dashboard.
              </h2>
              <p className="text-lg leading-8 text-white/78">
                Review ingredient risk, sugar triggers, allergy conflicts, previous scan trends,
                and daily guidance in one focused workspace.
              </p>
            </div>

            <button
              onClick={() => setLang(lang === "en" ? "ta" : "en")}
              className="w-fit rounded-full border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold backdrop-blur-md"
            >
              {lang === "en" ? "தமிழுக்கு மாற்று" : "Switch to English"}
            </button>
          </div>
        </section>

        <section className="flex items-center justify-center p-6 lg:p-16">
          <form onSubmit={submit} className="w-full max-w-md rounded-[32px] border border-[var(--panel-line)] bg-[var(--panel)] p-8 shadow-[0_30px_80px_rgba(28,66,44,0.12)]">
            <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
              Secure access
            </p>
            <h2 className="mb-8 text-3xl font-semibold">
              {mode === "login" ? t.loginTitle : t.registerTitle}
            </h2>

            {mode === "register" && (
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={t.name}
                className="mb-4 w-full rounded-2xl border border-[var(--panel-line)] bg-[var(--panel-soft)] px-4 py-4 outline-none transition focus:border-[var(--accent)]"
              />
            )}
            <input
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder={t.email}
              className="mb-4 w-full rounded-2xl border border-[var(--panel-line)] bg-[var(--panel-soft)] px-4 py-4 outline-none transition focus:border-[var(--accent)]"
            />
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={t.password}
              className="mb-4 w-full rounded-2xl border border-[var(--panel-line)] bg-[var(--panel-soft)] px-4 py-4 outline-none transition focus:border-[var(--accent)]"
            />
            {error && (
              <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                {error}
              </div>
            )}
            <button className="w-full rounded-2xl bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] px-4 py-4 text-lg font-semibold text-white shadow-[0_18px_40px_rgba(34,94,60,0.32)]">
              {mode === "login" ? t.login : t.register}
            </button>
            <button
              type="button"
              onClick={() => setMode(mode === "login" ? "register" : "login")}
              className="mt-5 w-full text-sm font-semibold text-[var(--muted)]"
            >
              {mode === "login" ? "New here? Create account" : "Already have an account? Sign in"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(() => JSON.parse(localStorage.getItem("visiondl-user") || "null"));
  const [page, setPage] = useState<Page>("Dashboard");
  const [lang, setLang] = useState<Language>(() => (localStorage.getItem("visiondl-lang") as Language) || "en");
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem("visiondl-contrast") === "true");
  const [history, setHistory] = useState<VisionResult[]>([]);
  const [stats, setStats] = useState<AnalyticsData | null>(null);
  const [piOnline, setPiOnline] = useState(false);
  const [streamHealthy, setStreamHealthy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; msg: string; type: "success" | "error" }[]>([]);
  const [compareItems, setCompareItems] = useState<VisionResult[]>([]);
  const [modelInfo, setModelInfo] = useState<any>(null);
  const [latestPopup, setLatestPopup] = useState<VisionResult | null>(null);
  const [tips, setTips] = useState<string[]>([]);
  const [tipIndex, setTipIndex] = useState(0);
  const [scanSource, setScanSource] = useState<"device" | "pi">("device");
  const [piUserEmail, setPiUserEmail] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const lastSeenTimestampRef = useRef<string | null>(null);
  const historyInitializedRef = useRef(false);

  const t = text[lang];

  useEffect(() => {
    localStorage.setItem("visiondl-lang", lang);
    localStorage.setItem("visiondl-contrast", String(highContrast));
    document.documentElement.classList.toggle("contrast-more", highContrast);
    document.body.classList.toggle("contrast-more", highContrast);
  }, [lang, highContrast]);

  const addToast = (msg: string, type: "success" | "error" = "success") => {
    setToasts((prev) => [...prev, { id: Date.now() + Math.random(), msg, type }]);
  };

  const playTone = (status: VisionResult["status"]) => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.type = status === "SAFE" ? "sine" : status === "RESTRICTED" ? "sawtooth" : "triangle";
      oscillator.frequency.value = status === "SAFE" ? 880 : status === "RESTRICTED" ? 220 : 440;
      gain.gain.value = 0.03;
      oscillator.start();
      oscillator.stop(context.currentTime + 0.28);
    } catch {
      console.warn("Tone playback unavailable");
    }
  };

  const announceResult = (result: VisionResult) => {
    const isRestricted = result.status === "RESTRICTED";
    addToast(isRestricted ? t.restrictedAlert : `${result.product} marked ${result.status.toLowerCase()}`, isRestricted ? "error" : "success");
    setLatestPopup(result);
    playTone(result.status);

    const announcement =
      result.status === "RESTRICTED"
        ? `${result.product} is unsafe for you.`
        : result.status === "MODERATE"
          ? `${result.product} should be used with caution.`
          : `${result.product} is safe.`;

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(announcement);
      utterance.rate = 1;
      utterance.pitch = 0.95;
      utterance.volume = 1;
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        console.warn("Speech synthesis unavailable");
      }
    }
  };

  const fetchData = async () => {
    if (!user) return;
    try {
      const [historyRes, analyticsRes, modelRes] = await Promise.all([
        fetch(`${API_BASE}/history?user=${encodeURIComponent(user.email)}`),
        fetch(`${API_BASE}/analytics?user=${encodeURIComponent(user.email)}`),
        fetch(`${API_BASE}/model-info`),
      ]);
      if (historyRes.ok) {
        const nextHistory = (await historyRes.json()) as VisionResult[];
        setHistory(nextHistory);
        const newestTimestamp = nextHistory[0]?.timestamp || null;
        if (!historyInitializedRef.current) {
          historyInitializedRef.current = true;
          lastSeenTimestampRef.current = newestTimestamp;
        } else if (newestTimestamp && newestTimestamp !== lastSeenTimestampRef.current) {
          lastSeenTimestampRef.current = newestTimestamp;
          announceResult(nextHistory[0]);
        }
      }
      if (analyticsRes.ok) {
        const nextStats = (await analyticsRes.json()) as AnalyticsData;
        setStats(nextStats);
      }
      if (modelRes.ok) {
        setModelInfo(await modelRes.json());
      }
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const interval = setInterval(fetchData, 8000);
    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    const loadTips = async () => {
      try {
        const response = await fetch("/tips.txt");
        const content = await response.text();
        const lines = content
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        setTips(lines);
      } catch {
        setTips([
          "Check for hidden sugars such as dextrose, maltose, and syrup blends.",
          "Short ingredient lists are easier to verify, but still inspect allergens carefully.",
          "Scan both the front label and the ingredients panel for better OCR confidence.",
        ]);
      }
    };
    loadTips();
  }, []);

  useEffect(() => {
    if (tips.length === 0) return;
    const interval = setInterval(() => {
      setTipIndex((current) => (current + 1) % tips.length);
    }, 10000);
    return () => clearInterval(interval);
  }, [tips]);

  useEffect(() => {
    const checkPi = async () => {
      try {
        const response = await fetch(PI_STATUS_URL, { signal: AbortSignal.timeout(2200) });
        if (!response.ok) {
          setPiOnline(false);
          return;
        }
        const payload = await response.json();
        setPiOnline(Boolean(payload.ok));
        setPiUserEmail(payload.user_email || "");
      } catch {
        setPiOnline(false);
      }
    };
    checkPi();
    const interval = setInterval(checkPi, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user) return;
    const events = new EventSource(`${EVENT_URL}?user=${encodeURIComponent(user.email)}`);
    events.addEventListener("processing", () => setLoading(true));
    events.addEventListener("result", (event) => {
      const nextResult = JSON.parse((event as MessageEvent).data) as VisionResult;
      setLoading(false);
      lastSeenTimestampRef.current = nextResult.timestamp || null;
      setHistory((prev) => [nextResult, ...prev.filter((item) => item.timestamp !== nextResult.timestamp)]);
      fetchData();
      announceResult(nextResult);
    });
    return () => events.close();
  }, [user, lang]);

  const exportCSV = () => {
    const headers = "Product,Status,Timestamp,Confidence,Source\n";
    const rows = history
      .map((item) => [item.product, item.status, item.timestamp, item.confidence, item.source].join(","))
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `visiondl_history_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const uploadScan = async (file: File) => {
    if (!user) return;
    const formData = new FormData();
    formData.append("image", file);
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/upload?user=${encodeURIComponent(user.email)}`, {
        method: "POST",
        body: formData,
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({ error: "Upload failed" }));
        addToast(data.error || "Upload failed", "error");
      }
    } catch {
      addToast("Unable to upload image right now.", "error");
    } finally {
      setLoading(false);
    }
  };

  const toggleAllergy = async (key: RiskKey) => {
    if (!user) return;
    const next = user.allergy_profile?.includes(key)
      ? user.allergy_profile.filter((item) => item !== key)
      : [...(user.allergy_profile || []), key];
    try {
      const response = await fetch(`${API_BASE}/auth/profile?user=${encodeURIComponent(user.email)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allergy_profile: next }),
      });
      if (!response.ok) {
        addToast("Profile update failed", "error");
        return;
      }
      const updatedUser = { ...user, allergy_profile: next };
      setUser(updatedUser);
      localStorage.setItem("visiondl-user", JSON.stringify(updatedUser));
      addToast("Sensitivity profile updated");
    } catch {
      addToast("Profile update failed", "error");
    }
  };

  const statusBreakdown = useMemo(
    () => [
      { label: "Safe", value: stats?.by_status.SAFE || 0, color: "#2f855a" },
      { label: "Caution", value: stats?.by_status.MODERATE || 0, color: "#c47c2f" },
      { label: "Unsafe", value: stats?.by_status.RESTRICTED || 0, color: "#b44949" },
    ],
    [stats]
  );

  const averages = useMemo(() => {
    if (history.length === 0) return { confidence: 0, topRisk: "Sugar", topRiskValue: 0 };
    const totals = risks.reduce(
      (acc, key) => {
        acc[key] = history.reduce((sum, item) => sum + (item.risk_scores[key] || 0), 0) / history.length;
        return acc;
      },
      {} as Record<RiskKey, number>
    );
    const [topRisk, topRiskValue] = Object.entries(totals).sort((a, b) => b[1] - a[1])[0];
    const confidence = history.reduce((sum, item) => sum + (item.confidence || 0), 0) / history.length;
    return {
      confidence,
      topRisk: riskLabels.en[topRisk as RiskKey],
      topRiskValue,
    };
  }, [history]);

  const safeRate = stats?.total ? Math.round(((stats.by_status.SAFE || 0) / stats.total) * 100) : 0;
  const currentTip = tips[tipIndex] || "Scan products from a bright angle to improve ingredient detection.";
  const cameraHealthy = piOnline || streamHealthy;

  if (!user) {
    return <AuthScreen onAuth={setUser} lang={lang} setLang={setLang} />;
  }

  return (
    <div className="min-h-screen bg-[var(--page)] text-[var(--ink)]">
      <aside className="fixed inset-y-0 left-0 z-20 w-72 border-r border-white/45 bg-[rgba(245,248,241,0.82)] px-6 py-7 backdrop-blur-xl">
        <div className="flex h-full flex-col">
          <div className="mb-10 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-white shadow-[0_18px_40px_rgba(34,94,60,0.28)]">
              <Icon kind="shield" className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--muted)]">VisionDL</p>
              <h1 className="text-2xl font-semibold">Forest Console</h1>
            </div>
          </div>

          <nav className="space-y-2">
            {(["Dashboard", "Scan", "History", "Analytics", "Model", "Settings"] as Page[]).map((item) => {
              const active = page === item;
              return (
                <button
                  key={item}
                  onClick={() => setPage(item)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${
                    active
                      ? "bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] text-white shadow-[0_18px_36px_rgba(34,94,60,0.24)]"
                      : "text-[var(--ink-soft)] hover:bg-white/80"
                  }`}
                >
                  <Icon kind={item.toLowerCase()} className="h-5 w-5" />
                  <span>{text[lang][item.toLowerCase()]}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto space-y-4">
            <div className="rounded-3xl border border-[var(--panel-line)] bg-[var(--panel)] p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">{t.piStatus}</p>
              <div className="mt-3 flex items-center gap-3">
                <span className={`h-3 w-3 rounded-full ${cameraHealthy ? "bg-emerald-500" : "bg-rose-500"}`} />
                <div>
                  <div className="font-semibold">{cameraHealthy ? t.piOnline : t.piOffline}</div>
                  <div className="text-sm text-[var(--muted)]">
                    {cameraHealthy ? "Live preview or camera service is reachable." : "Uploads still work even when the Pi camera is down."}
                  </div>
                  {piUserEmail && user.email !== piUserEmail && (
                    <div className="mt-2 text-xs font-semibold text-amber-700">
                      Pi scans are being sent as {piUserEmail}. Set the Pi user email to {user.email} for direct matching.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                localStorage.removeItem("visiondl-user");
                setUser(null);
              }}
              className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
            >
              <Icon kind="logout" className="h-5 w-5" />
              {t.logout}
            </button>
          </div>
        </div>
      </aside>

      <main className="ml-72 p-6 lg:p-10">
        <header className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">{t.hero}</p>
            <h2 className="mt-2 text-4xl font-semibold">{text[lang][page.toLowerCase()]}</h2>
            <p className="mt-2 text-base text-[var(--muted)]">
              {t.welcome}, {user.name}. Review visibility, safety, and scan history in one place.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="rounded-full border border-[var(--panel-line)] bg-[var(--panel)] px-4 py-2 text-sm font-semibold text-[var(--ink-soft)]">
              {safeRate}% safe rate in your last 7 days
            </div>
            <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
              cameraHealthy ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
            }`}>
              <span className={`h-2.5 w-2.5 rounded-full ${cameraHealthy ? "bg-emerald-500" : "bg-amber-500"}`} />
              {cameraHealthy ? "Camera ready" : "Use upload instead"}
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] font-semibold text-[var(--accent)]">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {page === "Dashboard" && (
            <motion.section key="dashboard" {...fade} className="space-y-8">
              <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
                {history[0] ? (
                  <ResultCard result={history[0]} lang={lang} allergies={user.allergy_profile} />
                ) : (
                  <div className="rounded-[28px] border border-dashed border-[var(--line-strong)] bg-[var(--panel)] p-10 text-center text-[var(--muted)]">
                    {t.noData}
                  </div>
                )}

                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <StatCard icon="scan" label="Total scans" value={history.length} detail="Your full product review count." />
                    <StatCard icon="safe" label="Safe products" value={stats?.by_status.SAFE || 0} detail="Marked safe in the last 7 days." />
                    <StatCard icon="alert" label="Unsafe products" value={stats?.by_status.RESTRICTED || 0} detail="Triggered by major risks or your saved sensitivities." />
                    <StatCard icon="spark" label="Avg confidence" value={`${Math.round(averages.confidence * 100)}%`} detail="OCR and model certainty across your scans." />
                  </div>

                  <div className="rounded-[28px] border border-[var(--panel-line)] bg-[linear-gradient(135deg,rgba(34,94,60,0.95),rgba(17,65,43,0.95))] p-6 text-white shadow-[0_28px_70px_rgba(21,63,39,0.32)]">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#cfe9d7]">Tips for today</p>
                        <AnimatePresence mode="wait">
                          <motion.p
                            key={tipIndex}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.35 }}
                            className="mt-4 text-lg font-medium leading-8 text-white/92"
                          >
                            {currentTip}
                          </motion.p>
                        </AnimatePresence>
                      </div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                        <Icon kind="quote" className="h-6 w-6 text-[#f8d497]" />
                      </div>
                    </div>
                    <p className="mt-5 text-sm text-white/70">Changes automatically every 10 seconds from `tips.txt`.</p>
                  </div>
                </div>
              </div>

              <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
                <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                  <div className="mb-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Previous scans overview</p>
                      <h3 className="mt-2 text-2xl font-semibold text-[var(--ink)]">Weekly scan trend</h3>
                    </div>
                    <div className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                      Last 7 days
                    </div>
                  </div>
                  <LineChart data={stats?.daily || []} />
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <StatTrendCard
                    title="Status balance"
                    subtitle="Safe, caution, and unsafe product count"
                    body={<MiniBarChart data={statusBreakdown} />}
                  />
                  <StatTrendCard
                    title="Highest recurring risk"
                    subtitle={`${averages.topRisk} appears most often in your recent scans`}
                    body={
                      <div className="space-y-4">
                        <div className="text-4xl font-semibold text-[var(--ink)]">{Math.round(averages.topRiskValue * 100)}%</div>
                        <div className="text-sm text-[var(--muted)]">
                          Based on your average score distribution across scan history.
                        </div>
                        <div className="rounded-2xl bg-[var(--panel-soft)] px-4 py-3 text-sm font-semibold text-[var(--ink-soft)]">
                          Focus area: {averages.topRisk}
                        </div>
                      </div>
                    }
                  />
                </div>
              </div>
            </motion.section>
          )}

          {page === "Scan" && (
            <motion.section key="scan" {...fade} className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
              <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6 shadow-[0_22px_70px_rgba(28,66,44,0.08)]">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Live scan area</p>
                    <h3 className="mt-2 text-2xl font-semibold">Camera preview and image upload</h3>
                  </div>
                  <div className={`rounded-full px-4 py-2 text-sm font-semibold ${
                    cameraHealthy ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
                  }`}>
                    {cameraHealthy ? "Preview available" : "Preview unavailable"}
                  </div>
                </div>

                <div className="relative aspect-video overflow-hidden rounded-[24px] border border-[var(--panel-line)] bg-[linear-gradient(135deg,#0d1f18,#1d372a)]">
                  <img
                    src={`${PI_STREAM_URL}?t=${Math.floor(Date.now() / 10000)}`}
                    alt="VisionDL Pi camera preview"
                    className="h-full w-full object-cover"
                    onLoad={() => setStreamHealthy(true)}
                    onError={() => setStreamHealthy(false)}
                  />
                  {!cameraHealthy && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[rgba(7,18,14,0.82)] px-8 text-center text-white">
                      <Icon kind="camera-off" className="mb-4 h-10 w-10 text-[#f6d6a6]" />
                      <p className="text-xl font-semibold">Pi camera is not reachable right now</p>
                      <p className="mt-2 max-w-md text-sm leading-7 text-white/74">
                        You can still scan immediately by uploading an image or opening the device camera.
                      </p>
                    </div>
                  )}
                  {loading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white">
                      <Icon kind="refresh" className="mb-4 h-10 w-10 animate-spin" />
                      <p className="text-xl font-semibold">Processing your scan...</p>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    onClick={() => {
                      setScanSource("device");
                      fileInputRef.current?.click();
                    }}
                    className="rounded-2xl bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] px-5 py-4 text-sm font-semibold text-white shadow-[0_16px_34px_rgba(34,94,60,0.24)]"
                  >
                    Upload image
                  </button>
                  <button
                    onClick={() => {
                      setScanSource("device");
                      cameraInputRef.current?.click();
                    }}
                    className="rounded-2xl border border-[var(--panel-line)] bg-[var(--panel-soft)] px-5 py-4 text-sm font-semibold text-[var(--ink)]"
                  >
                    Open device camera
                  </button>
                  <button
                    onClick={() => {
                      setScanSource("pi");
                      fileInputRef.current?.click();
                    }}
                    className="rounded-2xl border border-[var(--panel-line)] bg-white px-5 py-4 text-sm font-semibold text-[var(--ink-soft)]"
                  >
                    Upload Pi capture manually
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) uploadScan(file);
                    event.currentTarget.value = "";
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) uploadScan(file);
                    event.currentTarget.value = "";
                  }}
                />
              </div>

              <div className="space-y-6">
                <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Scan guidance</p>
                  <div className="mt-4 space-y-3 text-sm leading-7 text-[var(--ink-soft)]">
                    <p>Use bright lighting and keep the ingredients panel flat.</p>
                    <p>Upload close shots if small words are hard to read.</p>
                    <p>Saved sugar sensitivity will mark high-sugar scans as unsafe automatically.</p>
                    <p>Voice feedback announces whether the scanned product is safe or unsafe.</p>
                  </div>
                </div>

                <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Current mode</p>
                  <div className="mt-4 flex items-center justify-between rounded-2xl bg-[var(--panel-soft)] px-4 py-4">
                    <div>
                      <div className="font-semibold text-[var(--ink)]">{scanSource === "device" ? "Device upload flow" : "Pi-assisted upload flow"}</div>
                      <div className="text-sm text-[var(--muted)]">
                        {scanSource === "device" ? "Works even when the Pi is offline." : "Useful when you manually save Pi camera photos."}
                      </div>
                    </div>
                    <Icon kind="scan" className="h-6 w-6 text-[var(--accent)]" />
                  </div>
                </div>
              </div>
            </motion.section>
          )}

          {page === "History" && (
            <motion.section key="history" {...fade} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Scan library</p>
                  <h3 className="mt-2 text-2xl font-semibold">{history.length} recorded scans</h3>
                </div>
                <button
                  onClick={exportCSV}
                  className="rounded-full bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] px-5 py-3 text-sm font-semibold text-white shadow-[0_16px_34px_rgba(34,94,60,0.24)]"
                >
                  {t.export}
                </button>
              </div>

              <div className="grid gap-6 xl:grid-cols-2">
                {history.map((item) => (
                  <div key={`${item.timestamp}-${item.product}`} className="relative">
                    <ResultCard result={item} lang={lang} allergies={user.allergy_profile} />
                    <button
                      onClick={() =>
                        setCompareItems((prev) =>
                          prev.includes(item) ? prev.filter((entry) => entry !== item) : [...prev, item].slice(-2)
                        )
                      }
                      className={`absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full border ${
                        compareItems.includes(item)
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                          : "border-[var(--panel-line)] bg-white text-[var(--muted)]"
                      }`}
                    >
                      <Icon kind="compare" className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </motion.section>
          )}

          {page === "Analytics" && (
            <motion.section key="analytics" {...fade} className="space-y-6">
              <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
                <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Risk distribution</p>
                  <div className="mt-6 flex flex-col items-center gap-8 lg:flex-row">
                    <DonutChart data={stats?.risk_counts || {}} />
                    <div className="w-full space-y-4">
                      {risks.map((key) => (
                        <div key={key} className="flex items-center justify-between rounded-2xl bg-[var(--panel-soft)] px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="h-3 w-3 rounded-full bg-[var(--accent)]" />
                            <span className="font-semibold text-[var(--ink-soft)]">{riskLabels[lang][key]}</span>
                          </div>
                          <span className="font-semibold text-[var(--ink)]">{stats?.risk_counts[key] || 0}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  <StatTrendCard
                    title="Weekly activity"
                    subtitle="How many products were reviewed each day"
                    body={<LineChart data={stats?.daily || []} compact />}
                  />
                  <StatTrendCard
                    title="Safety mix"
                    subtitle="Recent product outcomes"
                    body={<MiniBarChart data={statusBreakdown} />}
                  />
                  <StatTrendCard
                    title="Most recent status"
                    subtitle={history[0] ? history[0].product : "No scans yet"}
                    body={
                      history[0] ? (
                        <div className="space-y-3">
                          <StatusBadge status={history[0].status} lang={lang} />
                          <p className="text-sm text-[var(--muted)]">
                            Confidence {Math.round(history[0].confidence * 100)}% with {history[0].ingredients?.length || 0} ingredients detected.
                          </p>
                        </div>
                      ) : (
                        <p className="text-sm text-[var(--muted)]">Start scanning to unlock this view.</p>
                      )
                    }
                  />
                  <StatTrendCard
                    title="Sensitivity watch"
                    subtitle="Rules shaped by your saved profile"
                    body={
                      <div className="space-y-3">
                        <div className="text-3xl font-semibold text-[var(--ink)]">{user.allergy_profile?.length || 0}</div>
                        <p className="text-sm text-[var(--muted)]">
                          Sugar, nut, soy, dairy, and additives can upgrade a result to unsafe when detected strongly.
                        </p>
                      </div>
                    }
                  />
                </div>
              </div>
            </motion.section>
          )}

          {page === "Model" && (
            <motion.section key="model" {...fade} className="space-y-6">
              <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
                <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Model status</p>
                  <h3 className="mt-2 text-2xl font-semibold">DistilBERT + CNN inspection</h3>
                  <div className="mt-5 space-y-4">
                    <div className="rounded-2xl bg-[var(--panel-soft)] px-4 py-4">
                      <div className="text-sm text-[var(--muted)]">Architecture</div>
                      <div className="mt-1 font-semibold text-[var(--ink)]">{modelInfo?.architecture || "Loading..."}</div>
                    </div>
                    <div className="rounded-2xl bg-[var(--panel-soft)] px-4 py-4">
                      <div className="text-sm text-[var(--muted)]">Base model</div>
                      <div className="mt-1 font-semibold text-[var(--ink)]">{modelInfo?.model_name || "Loading..."}</div>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-2xl bg-[var(--panel-soft)] px-4 py-4">
                        <div className="text-sm text-[var(--muted)]">Total params</div>
                        <div className="mt-1 text-2xl font-semibold text-[var(--ink)]">{modelInfo?.total_parameters?.toLocaleString?.() || "-"}</div>
                      </div>
                      <div className="rounded-2xl bg-[var(--panel-soft)] px-4 py-4">
                        <div className="text-sm text-[var(--muted)]">Trainable params</div>
                        <div className="mt-1 text-2xl font-semibold text-[var(--ink)]">{modelInfo?.trainable_parameters?.toLocaleString?.() || "-"}</div>
                      </div>
                    </div>
                    <div className={`rounded-2xl px-4 py-4 text-sm font-semibold ${
                      modelInfo?.artifacts_ready ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
                    }`}>
                      {modelInfo?.artifacts_ready ? "Trained model artifacts are available." : "Training artifacts are not ready yet or training is still in progress."}
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Model summary</p>
                    <div className="mt-4 space-y-3">
                      {(modelInfo?.summary || []).map((line: string) => (
                        <div key={line} className="rounded-2xl bg-[var(--panel-soft)] px-4 py-3 text-sm font-semibold text-[var(--ink-soft)]">
                          {line}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">TensorBoard</p>
                    <div className="mt-4 space-y-3 text-sm leading-7 text-[var(--ink-soft)]">
                      <p>Logs are written to the TensorBoard directory after training starts.</p>
                      <p className="rounded-2xl bg-[var(--panel-soft)] px-4 py-3 font-mono text-xs break-all">
                        {modelInfo?.tensorboard_logdir || "Waiting for training logs..."}
                      </p>
                      <p>Run TensorBoard against that log directory to inspect loss curves and training progress.</p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.section>
          )}

          {page === "Settings" && (
            <motion.section key="settings" {...fade} className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
              <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">{t.allergies}</p>
                <h3 className="mt-2 text-2xl font-semibold">Personal safety profile</h3>
                <p className="mt-3 text-sm leading-7 text-[var(--muted)]">
                  Save your sensitivities so the system can treat matching ingredients as unsafe. For example,
                  turning on sugar will mark high-sugar products unsafe during scans.
                </p>
                <div className="mt-6 grid gap-3">
                  {risks.map((key) => {
                    const selected = user.allergy_profile?.includes(key);
                    return (
                      <button
                        key={key}
                        onClick={() => toggleAllergy(key)}
                        className={`flex items-center justify-between rounded-2xl border px-4 py-4 text-left transition ${
                          selected
                            ? "border-rose-200 bg-rose-600 text-white"
                            : "border-[var(--panel-line)] bg-[var(--panel-soft)] text-[var(--ink)]"
                        }`}
                      >
                        <div>
                          <div className="font-semibold">{riskLabels[lang][key]}</div>
                          <div className={`text-sm ${selected ? "text-rose-50" : "text-[var(--muted)]"}`}>
                            {key === "diabetes"
                              ? "Flags sugar-heavy products as unsafe for you."
                              : key === "nut"
                                ? "Blocks nut-containing items."
                                : key === "soy"
                                  ? "Blocks soy-containing items."
                                  : key === "lactose"
                                    ? "Blocks dairy and lactose ingredients."
                                    : "Raises alerts for additives and chemicals."}
                          </div>
                        </div>
                        <Icon kind={selected ? "check" : "plus"} className="h-5 w-5" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-6">
                <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Interface</p>
                  <div className="mt-5 space-y-4">
                    <Toggle label={t.dark} checked={highContrast} onChange={setHighContrast} />
                    <div className="rounded-2xl border border-[var(--panel-line)] bg-[var(--panel-soft)] p-4">
                      <div className="mb-3 text-sm font-semibold text-[var(--ink)]">Language</div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setLang("en")}
                          className={`rounded-xl px-4 py-2 text-sm font-semibold ${
                            lang === "en" ? "bg-[var(--accent)] text-white" : "bg-white text-[var(--ink-soft)]"
                          }`}
                        >
                          English
                        </button>
                        <button
                          onClick={() => setLang("ta")}
                          className={`rounded-xl px-4 py-2 text-sm font-semibold ${
                            lang === "ta" ? "bg-[var(--accent)] text-white" : "bg-white text-[var(--ink-soft)]"
                          }`}
                        >
                          தமிழ்
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Accessibility improvements</p>
                  <div className="mt-4 space-y-3 text-sm leading-7 text-[var(--ink-soft)]">
                    <p>Text contrast has been increased across cards, badges, and action buttons.</p>
                    <p>The palette now uses forest greens with warm gold accents for clearer hierarchy.</p>
                    <p>Voice announcements confirm whether each scanned product is safe or unsafe.</p>
                  </div>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {latestPopup && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(7,18,14,0.45)] p-6 backdrop-blur-sm">
          <motion.div initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-full max-w-2xl rounded-[32px] border border-[var(--panel-line)] bg-[var(--panel)] p-6 shadow-[0_32px_90px_rgba(16,43,28,0.28)]">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Instant analysis</p>
                <h3 className="mt-2 text-2xl font-semibold text-[var(--ink)]">{latestPopup.product}</h3>
              </div>
              <button onClick={() => setLatestPopup(null)} className="rounded-full bg-[var(--panel-soft)] p-2 text-[var(--ink-soft)]">
                <Icon kind="x" className="h-5 w-5" />
              </button>
            </div>
            <div className="mb-5 flex flex-wrap items-center gap-4">
              <StatusBadge status={latestPopup.status} lang={lang} />
              <div className="text-sm font-semibold text-[var(--muted)]">
                Confidence {Math.round((latestPopup.confidence || 0) * 100)}%
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-3xl bg-[var(--panel-soft)] p-4">
                <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Reasons</div>
                <div className="space-y-2">
                  {latestPopup.reasons.slice(0, 4).map((reason, index) => (
                    <div key={`${reason}-${index}`} className="text-sm font-semibold text-[var(--ink-soft)]">{reason}</div>
                  ))}
                </div>
              </div>
              <div className="rounded-3xl bg-[var(--panel-soft)] p-4">
                <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Ingredients</div>
                <div className="flex flex-wrap gap-2">
                  {(latestPopup.ingredients || []).slice(0, 8).map((ingredient, index) => (
                    <span key={`${ingredient}-${index}`} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[var(--ink-soft)]">
                      {ingredient}
                    </span>
                  ))}
                  {(!latestPopup.ingredients || latestPopup.ingredients.length === 0) && (
                    <span className="text-sm text-[var(--muted)]">No clear ingredients detected yet.</span>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}

      {compareItems.length === 2 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-50 bg-[rgba(7,18,14,0.82)] p-6 backdrop-blur-md lg:p-14">
          <button onClick={() => setCompareItems([])} className="absolute right-6 top-6 text-white lg:right-10 lg:top-10">
            <Icon kind="x" className="h-8 w-8" />
          </button>
          <div className="grid h-full gap-6 overflow-auto xl:grid-cols-2">
            {compareItems.map((item) => (
              <ResultCard
                key={`${item.timestamp}-${item.product}`}
                result={item}
                lang={lang}
                allergies={user.allergy_profile}
                tone="dark"
              />
            ))}
          </div>
        </motion.div>
      )}

      <div className="fixed bottom-0 right-0 z-50 space-y-3 p-6">
        <AnimatePresence>
          {toasts.map((toast) => (
            <Toast
              key={toast.id}
              message={toast.msg}
              type={toast.type}
              onClose={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
