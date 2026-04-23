import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number | null | undefined, decimals = 2): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}

export function formatPct(n: number | null | undefined, decimals = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `${(n * 100).toFixed(decimals)}%`;
}

export function formatDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function verdictClass(v: string | null | undefined): string {
  switch (v) {
    case "pass": return "verdict-pass";
    case "warn": return "verdict-warn";
    case "fail": return "verdict-fail";
    default: return "verdict-na";
  }
}

export function verdictLabel(v: string | null | undefined): string {
  switch (v) {
    case "pass": return "Pass";
    case "warn": return "Warn";
    case "fail": return "Fail";
    default: return "N/A";
  }
}
