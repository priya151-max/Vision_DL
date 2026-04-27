import React from "react";
import { motion } from "framer-motion";
import { Language, RiskKey, risks, Status } from "./types";

export function Icon({ kind, className = "h-6 w-6" }: { kind: string; className?: string }) {
  const icons: Record<string, string> = {
    dashboard: "M4 13h7V4H4v9Zm0 7h7v-5H4v5Zm9 0h7V11h-7v9Zm0-16v5h7V4h-7Z",
    scan: "M6 4h3M15 4h3M20 9v2M20 15v2M6 20h3M15 20h3M4 9v2M4 15v2M9 9l6 6m0-6-6 6",
    history: "M12 8v5l3 2m7-3a8 8 0 1 1-2.34-5.66L22 4v6h-6",
    analytics: "M5 19V9m7 10V5m7 14v-7",
    model: "M4 6h16M4 12h16M4 18h10M18 18h2",
    settings: "M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7Zm8 3.5-.9-.5a7.7 7.7 0 0 0-.4-1.1l.5-.9-1.7-1.7-.9.5c-.35-.17-.72-.31-1.1-.45L15 5h-2l-.5.95c-.38.14-.75.28-1.1.45l-.9-.5-1.7 1.7.5.9c-.17.35-.31.72-.45 1.1L5 10v2l.95.5c.14.38.28.75.45 1.1l-.5.9 1.7 1.7.9-.5c.35.17.72.31 1.1.45L10 19h2l.5-.95c.38-.14.75-.28 1.1-.45l.9.5 1.7-1.7-.5-.9c.17-.35.31-.72.45-1.1L20 14v-2Z",
    shield: "M12 3 20 6v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6l8-3Z",
    safe: "M20 6 9 17l-5-5",
    alert: "M12 3 2 21h20L12 3Zm0 6v5m0 4h.01",
    spark: "M12 3l1.4 4.6L18 9l-4.6 1.4L12 15l-1.4-4.6L6 9l4.6-1.4L12 3Zm7 13 0 0M5 17l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z",
    quote: "M8 8h4v6H6V9l2-1Zm8 0h4v6h-6V9l2-1Z",
    leaf: "M19 3c-6 1-11 6-12 12-.4 2 .2 4 1.5 5.5C10 22 12 22.4 14 22c6-1 11-6 12-12 .4-2-.2-4-1.5-5.5C23 3 21 2.6 19 3ZM7 17c2-4 6-8 11-11",
    refresh: "M21 3v6h-6M3 21v-6h6M20.49 9A9 9 0 0 0 5 5.64L3 7m18 10-2 1.36A9 9 0 0 1 3.51 15",
    camera: "M4 8h3l1.5-2h7L17 8h3v10H4V8Zm8 8a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
    "camera-off": "M3 3l18 18M10.5 6h5L17 8h3v8.5M4.6 4.6 4 5v13h13",
    compare: "M9 4H5v16h4M19 4h-4v16h4M9 8h6M9 12h6M9 16h6",
    plus: "M12 5v14M5 12h14",
    check: "M20 6 9 17l-5-5",
    x: "M18 6 6 18M6 6l12 12",
    logout: "M10 17l5-5-5-5M15 12H3m8-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7",
  };

  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[kind] || icons.shield} />
    </svg>
  );
}

export function StatusBadge({ status, lang }: { status: Status; lang: Language }) {
  const labels: Record<Language, Record<Status, string>> = {
    en: { SAFE: "Safe", MODERATE: "Caution", RESTRICTED: "Unsafe" },
    ta: { SAFE: "Safe", MODERATE: "Caution", RESTRICTED: "Unsafe" },
  };
  const styles: Record<Status, string> = {
    SAFE: "border-emerald-200 bg-emerald-50 text-emerald-800",
    MODERATE: "border-amber-200 bg-amber-50 text-amber-800",
    RESTRICTED: "border-rose-200 bg-rose-50 text-rose-800",
  };
  return <span className={`rounded-full border px-4 py-2 text-sm font-semibold ${styles[status]}`}>{labels[lang][status]}</span>;
}

export function RiskBar({
  label,
  value,
  isAllergy,
  dark = false,
}: {
  label: string;
  value: number;
  isAllergy?: boolean;
  dark?: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className={`flex items-center justify-between text-xs font-semibold uppercase tracking-[0.16em] ${dark ? "text-white/70" : "text-[var(--muted)]"}`}>
        <span className={`flex items-center gap-2 ${isAllergy ? "text-rose-500" : ""}`}>
          {isAllergy && <span className="h-2 w-2 rounded-full bg-rose-500" />}
          {label}
        </span>
        <span>{Math.round(value * 100)}%</span>
      </div>
      <div className={`h-2.5 overflow-hidden rounded-full ${dark ? "bg-white/10" : "bg-[var(--line)]"}`}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, Math.round(value * 100))}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className={`h-full rounded-full ${
            isAllergy && value >= 0.5 ? "bg-rose-500" : value >= 0.75 ? "bg-[#b44949]" : value >= 0.4 ? "bg-[#c47c2f]" : "bg-[var(--accent)]"
          }`}
        />
      </div>
    </div>
  );
}

export function RadarChart({ scores, dark = false }: { scores: Record<RiskKey, number>; dark?: boolean }) {
  const points = risks
    .map((key, index) => {
      const angle = (Math.PI * 2 * index) / risks.length - Math.PI / 2;
      const radius = 38 * (scores[key] || 0.05);
      return `${50 + radius * Math.cos(angle)},${50 + radius * Math.sin(angle)}`;
    })
    .join(" ");

  return (
    <div className="relative h-36 w-36">
      <svg viewBox="0 0 100 100" className="h-full w-full">
        {[0.25, 0.5, 0.75, 1].map((scale) => (
          <polygon
            key={scale}
            points={risks
              .map((_, index) => {
                const angle = (Math.PI * 2 * index) / risks.length - Math.PI / 2;
                const radius = 38 * scale;
                return `${50 + radius * Math.cos(angle)},${50 + radius * Math.sin(angle)}`;
              })
              .join(" ")}
            className={dark ? "fill-none stroke-white/12" : "fill-none stroke-[var(--line-strong)]"}
            strokeWidth="0.8"
          />
        ))}
        {risks.map((_, index) => {
          const angle = (Math.PI * 2 * index) / risks.length - Math.PI / 2;
          return (
            <line
              key={index}
              x1="50"
              y1="50"
              x2={50 + 38 * Math.cos(angle)}
              y2={50 + 38 * Math.sin(angle)}
              className={dark ? "stroke-white/12" : "stroke-[var(--line-strong)]"}
              strokeWidth="0.8"
            />
          );
        })}
        <polygon points={points} fill="rgba(34,94,60,0.18)" stroke="var(--accent)" strokeWidth="2.2" />
      </svg>
    </div>
  );
}

export function ConfidenceGauge({ value, dark = false }: { value: number; dark?: boolean }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - value * circumference;

  return (
    <div className="relative h-24 w-24">
      <svg className="h-full w-full -rotate-90">
        <circle cx="48" cy="48" r={radius} className={dark ? "fill-none stroke-white/10" : "fill-none stroke-[var(--line)]"} strokeWidth="8" />
        <motion.circle
          cx="48"
          cy="48"
          r={radius}
          className="fill-none stroke-[var(--accent)]"
          strokeWidth="8"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.8 }}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-lg font-semibold ${dark ? "text-white" : "text-[var(--ink)]"}`}>{Math.round(value * 100)}%</span>
        <span className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${dark ? "text-white/60" : "text-[var(--muted)]"}`}>Confidence</span>
      </div>
    </div>
  );
}

export function DonutChart({ data }: { data: Record<string, number> }) {
  const entries = Object.entries(data);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  const colors = ["#225e3c", "#b78c45", "#b44949", "#5b8a72", "#cfb07a"];

  if (total === 0) {
    return <div className="text-sm text-[var(--muted)]">No analytics data yet.</div>;
  }

  let currentAngle = -90;
  return (
    <div className="relative h-44 w-44">
      <svg viewBox="0 0 100 100" className="h-full w-full">
        {entries.map(([key, value], index) => {
          if (!value) return null;
          const sweep = (value / total) * 360;
          const start = (currentAngle * Math.PI) / 180;
          const end = ((currentAngle + sweep) * Math.PI) / 180;
          const x1 = 50 + 40 * Math.cos(start);
          const y1 = 50 + 40 * Math.sin(start);
          const x2 = 50 + 40 * Math.cos(end);
          const y2 = 50 + 40 * Math.sin(end);
          const largeArc = sweep > 180 ? 1 : 0;
          const path = `M 50 50 L ${x1} ${y1} A 40 40 0 ${largeArc} 1 ${x2} ${y2} Z`;
          currentAngle += sweep;
          return <path key={key} d={path} fill={colors[index % colors.length]} />;
        })}
        <circle cx="50" cy="50" r="24" fill="var(--panel)" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold text-[var(--ink)]">{total}</span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">Signals</span>
      </div>
    </div>
  );
}

export function LineChart({
  data,
  compact = false,
}: {
  data: { date: string; total: number; safe: number; restricted: number }[];
  compact?: boolean;
}) {
  if (!data.length) {
    return <div className="rounded-2xl bg-[var(--panel-soft)] p-6 text-sm text-[var(--muted)]">No chart data available yet.</div>;
  }

  const maxValue = Math.max(...data.map((item) => item.total), 1);
  const width = 320;
  const height = compact ? 150 : 220;
  const padding = 20;
  const xStep = (width - padding * 2) / Math.max(data.length - 1, 1);

  const makePath = (selector: (point: (typeof data)[number]) => number) =>
    data
      .map((point, index) => {
        const x = padding + index * xStep;
        const y = height - padding - (selector(point) / maxValue) * (height - padding * 2);
        return `${index === 0 ? "M" : "L"} ${x} ${y}`;
      })
      .join(" ");

  const totalPath = makePath((point) => point.total);
  const safePath = makePath((point) => point.safe);
  const restrictedPath = makePath((point) => point.restricted);

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
        {[0, 1, 2, 3].map((index) => {
          const y = padding + ((height - padding * 2) / 3) * index;
          return <line key={index} x1={padding} x2={width - padding} y1={y} y2={y} stroke="var(--line-strong)" strokeDasharray="4 4" />;
        })}
        <path d={totalPath} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
        <path d={safePath} fill="none" stroke="#5b8a72" strokeWidth="2.5" strokeLinecap="round" />
        <path d={restrictedPath} fill="none" stroke="#b44949" strokeWidth="2.5" strokeLinecap="round" />
        {data.map((point, index) => {
          const x = padding + index * xStep;
          const y = height - padding - (point.total / maxValue) * (height - padding * 2);
          return <circle key={point.date} cx={x} cy={y} r="4" fill="var(--accent)" />;
        })}
      </svg>
      <div className="mt-4 grid grid-cols-2 gap-3 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)] md:grid-cols-4">
        {data.map((point) => (
          <div key={point.date} className="rounded-2xl bg-[var(--panel-soft)] px-3 py-2">
            <div>{new Date(point.date).toLocaleDateString(undefined, { weekday: "short" })}</div>
            <div className="mt-1 text-sm font-semibold normal-case tracking-normal text-[var(--ink)]">{point.total} scans</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MiniBarChart({
  data,
}: {
  data: { label: string; value: number; color: string }[];
}) {
  const maxValue = Math.max(...data.map((item) => item.value), 1);
  return (
    <div className="space-y-4">
      {data.map((item) => (
        <div key={item.label} className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-[var(--ink-soft)]">{item.label}</span>
            <span className="font-semibold text-[var(--ink)]">{item.value}</span>
          </div>
          <div className="h-3 rounded-full bg-[var(--line)]">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${(item.value / maxValue) * 100}%` }}
              transition={{ duration: 0.7 }}
              className="h-full rounded-full"
              style={{ backgroundColor: item.color }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StatTrendCard({
  title,
  subtitle,
  body,
}: {
  title: string;
  subtitle: string;
  body: React.ReactNode;
}) {
  return (
    <div className="rounded-[28px] border border-[var(--panel-line)] bg-[var(--panel)] p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">{title}</p>
      <h3 className="mt-2 text-xl font-semibold text-[var(--ink)]">{subtitle}</h3>
      <div className="mt-5">{body}</div>
    </div>
  );
}
