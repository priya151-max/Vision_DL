export type Status = "SAFE" | "MODERATE" | "RESTRICTED";
export type RiskKey = "diabetes" | "nut" | "soy" | "lactose" | "chemical_sensitivity";
export type Page = "Dashboard" | "Scan" | "History" | "Analytics" | "Model" | "Settings";
export type Language = "en" | "ta";

export type User = {
  id: string;
  name: string;
  email: string;
  allergy_profile?: RiskKey[];
};

export type VisionResult = {
  product: string;
  status: Status;
  risk_scores: Record<RiskKey, number>;
  reasons: string[];
  suggestion: string;
  confidence: number;
  is_blurry: boolean;
  ingredients?: string[];
  timestamp?: string;
  source?: "upload" | "pi_camera";
  safety_flags?: string[];
};

export type AnalyticsData = {
  risk_counts: Record<RiskKey, number>;
  by_status: { SAFE: number; MODERATE: number; RESTRICTED: number };
  daily: { date: string; total: number; safe: number; restricted: number }[];
  total: number;
};

export const risks: RiskKey[] = ["diabetes", "nut", "soy", "lactose", "chemical_sensitivity"];

const host = window.location.hostname; 
export const API_BASE = `http://${host}:8080`; 
export const EVENT_URL = `http://${host}:8080/events`;
export const PI_STREAM_URL = `http://${host}:5001/stream`;
export const PI_STATUS_URL = `http://${host}:5001/status`;

export const fade = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.35 },
};
