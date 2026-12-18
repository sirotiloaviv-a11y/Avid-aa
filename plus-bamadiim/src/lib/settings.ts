import { db } from "./db";

/** Business settings with defaults. All rates configurable by the CEO. */
export const SETTING_DEFAULTS = {
  vatRate: 0.18,
  corporateTaxRate: 0.23,
  initialCapital: 60000,
  businessCoachingTriggerProfit: 10000,
  chatHours: { start: 9, end: 20, days: [0, 1, 2, 3, 4] as number[] },
  telegramReportHour: 21,
  companyName: "פלוס במדים",
};

export type BusinessSettings = typeof SETTING_DEFAULTS;

export async function getSettings(): Promise<BusinessSettings> {
  const rows = await db.businessSetting.findMany();
  const out = { ...SETTING_DEFAULTS } as Record<string, unknown>;
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out as BusinessSettings;
}

export async function setSetting<K extends keyof BusinessSettings>(key: K, value: BusinessSettings[K]) {
  await db.businessSetting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } });
}
