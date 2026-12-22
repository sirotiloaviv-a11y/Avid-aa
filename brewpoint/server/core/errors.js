export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
export const badRequest = (message, details) => new ApiError(400, 'VALIDATION_ERROR', message, details);
export const notFound = (what) => new ApiError(404, 'NOT_FOUND', `${what}: לא נמצא`);

// ---- Validation helpers. Each returns the clean value or throws a 400. ----
export function str(value, field, { max = 200, required = true } = {}) {
  if (value == null || value === '') {
    if (required) throw badRequest(`${field}: שדה חובה`, { field });
    return '';
  }
  if (typeof value !== 'string') throw badRequest(`${field}: יש להזין טקסט`, { field });
  const v = value.trim();
  if (required && !v) throw badRequest(`${field}: שדה חובה`, { field });
  if (v.length > max) throw badRequest(`${field}: עד ${max} תווים`, { field });
  return v;
}
export function num(value, field, { min = 0, max = 1e7, integer = false, exclusiveMin = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw badRequest(`${field}: יש להזין מספר`, { field });
  if (integer && !Number.isInteger(value)) throw badRequest(`${field}: יש להזין מספר שלם`, { field });
  if (exclusiveMin ? value <= min : value < min)
    throw badRequest(`${field}: הערך חייב להיות ${exclusiveMin ? 'גדול מ־' : 'לפחות '}${min}`, { field });
  if (value > max) throw badRequest(`${field}: הערך המרבי הוא ${max.toLocaleString('he-IL')}`, { field });
  return integer ? value : Math.round(value * 1000) / 1000;
}
export function date(value, field) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))
    throw badRequest(`${field}: תאריך לא תקין`, { field });
  return value;
}
export function oneOf(value, field, allowed) {
  if (!allowed.includes(value)) throw badRequest(`${field}: ערך לא תקין`, { field });
  return value;
}
