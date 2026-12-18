import type { LeadSource, LeadStage } from "@prisma/client";

export const STAGES: { key: LeadStage; label: string; color: string }[] = [
  { key: "NEW", label: "ליד חדש", color: "bg-sky-500" },
  { key: "PENDING", label: "ממתין לטיפול", color: "bg-slate-400" },
  { key: "NO_ANSWER", label: "לא ענה", color: "bg-amber-500" },
  { key: "FIRST_CALL", label: "שיחה ראשונה", color: "bg-olive-400" },
  { key: "INTERESTED", label: "מתעניין", color: "bg-lime-600" },
  { key: "HESITATING", label: "מתלבט", color: "bg-yellow-500" },
  { key: "FOLLOW_UP", label: "פולואפ", color: "bg-violet-500" },
  { key: "PAYMENT_LINK_SENT", label: "נשלח קישור תשלום", color: "bg-teal-500" },
  { key: "WON", label: "נסגר בהצלחה", color: "bg-success" },
  { key: "NOT_RELEVANT", label: "לא רלוונטי", color: "bg-slate-500" },
  { key: "LOST", label: "אבד", color: "bg-danger" },
];
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.key, s.label])) as Record<LeadStage, string>;

export const SOURCE_LABEL: Record<LeadSource, string> = { LANDING_PAGE: "דף נחיתה", QUIZ: "שאלון התאמה", INSTAGRAM: "אינסטגרם", TIKTOK: "טיקטוק", FACEBOOK: "פייסבוק", GOOGLE_ADS: "Google Ads", YOUTUBE: "יוטיוב", ORGANIC: "אורגני", REFERRAL: "חבר מביא חבר", WHATSAPP: "וואטסאפ", PHONE: "טלפון", IMPORT: "ייבוא", OTHER: "אחר" };

/** Normalise Israeli phone numbers for duplicate detection. */
export function normalizePhone(p: string) {
  const digits = p.replace(/\D/g, "");
  if (digits.startsWith("972")) return `0${digits.slice(3)}`;
  return digits;
}

/** Minimal RFC-4180 CSV parser (quotes, commas, newlines). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", q = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row);
  return rows;
}

/** CSV cell escaping incl. formula-injection guard for Excel. */
export function csvCell(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
