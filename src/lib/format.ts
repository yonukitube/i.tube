import type { Lang } from "@/data/catalog";

export function formatDuration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = hours ? String(minutes).padStart(2, "0") : String(minutes);
  const ss = String(secs).padStart(2, "0");
  return hours ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatCount(value: number, lang: Lang) {
  const abs = Math.abs(value);
  const trim = (n: number) => {
    const text = n.toFixed(1);
    return text.endsWith(".0") ? text.slice(0, -2) : text;
  };
  if (abs >= 1_000_000) {
    const n = trim(value / 1_000_000);
    return lang === "ar" ? `${n} مليون` : `${n}M`;
  }
  if (abs >= 1_000) {
    const n = trim(value / 1_000);
    return lang === "ar" ? `${n} ألف` : `${n}K`;
  }
  return new Intl.NumberFormat(lang === "ar" ? "ar" : "en", {
    numberingSystem: "latn",
  }).format(value);
}

export function formatAgo(iso: string, lang: Lang) {
  const diff = Date.now() - new Date(iso).getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const month = 30 * day;
  const year = 365 * day;
  const pick = (ar: string, en: string) => (lang === "ar" ? ar : en);
  if (!Number.isFinite(diff) || diff < hour) return pick("اليوم", "Today");
  if (diff < day) {
    const n = Math.floor(diff / hour);
    return pick(n === 1 ? "قبل ساعة" : `قبل ${n} س`, n === 1 ? "1 hour ago" : `${n} hours ago`);
  }
  if (diff < month) {
    const n = Math.floor(diff / day);
    return pick(n === 1 ? "قبل يوم" : `قبل ${n} يوم`, n === 1 ? "1 day ago" : `${n} days ago`);
  }
  if (diff < year) {
    const n = Math.floor(diff / month);
    return pick(n === 1 ? "قبل شهر" : `قبل ${n} شهر`, n === 1 ? "1 month ago" : `${n} months ago`);
  }
  const n = Math.floor(diff / year);
  return pick(n === 1 ? "قبل سنة" : `قبل ${n} سنة`, n === 1 ? "1 year ago" : `${n} years ago`);
}

export function cleanText(value: string, max: number) {
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
}
