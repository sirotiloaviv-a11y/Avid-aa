import Decimal from "decimal.js";

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export type MoneyLike = Decimal | number | string | { toString(): string };

export const D = (v: MoneyLike | null | undefined) => new Decimal(v == null ? 0 : v.toString());

export const DEFAULT_VAT_RATE = 0.18;

/** Split a VAT-inclusive gross amount into net + VAT (rounded to agorot). */
export function splitVat(gross: MoneyLike, vatRate: MoneyLike = DEFAULT_VAT_RATE) {
  const g = D(gross);
  const net = g.div(D(1).plus(D(vatRate))).toDecimalPlaces(2);
  return { gross: g.toDecimalPlaces(2), net, vat: g.minus(net).toDecimalPlaces(2) };
}

export function sum(values: MoneyLike[]) {
  return values.reduce<Decimal>((acc, v) => acc.plus(D(v)), D(0));
}

const ils = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: 0 });
const ils2 = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatILS(v: MoneyLike, cents = false) {
  const n = D(v).toNumber();
  return cents ? ils2.format(n) : ils.format(n);
}

export function formatPct(v: number, digits = 1) {
  if (!Number.isFinite(v)) return "—";
  return `${v.toFixed(digits)}%`;
}

export function toNum(v: MoneyLike | null | undefined) {
  return D(v).toNumber();
}
