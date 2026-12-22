export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
export const badRequest = (message, details) => new ApiError(400, 'VALIDATION_ERROR', message, details);
export const notFound = (what) => new ApiError(404, 'NOT_FOUND', `${what} not found`);

// ---- Validation helpers. Each returns the clean value or throws a 400. ----
export function str(value, field, { max = 200, required = true } = {}) {
  if (value == null || value === '') {
    if (required) throw badRequest(`${field} is required`, { field });
    return '';
  }
  if (typeof value !== 'string') throw badRequest(`${field} must be text`, { field });
  const v = value.trim();
  if (required && !v) throw badRequest(`${field} is required`, { field });
  if (v.length > max) throw badRequest(`${field} must be ${max} characters or fewer`, { field });
  return v;
}
export function num(value, field, { min = 0, max = 1e7, integer = false, exclusiveMin = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw badRequest(`${field} must be a number`, { field });
  if (integer && !Number.isInteger(value)) throw badRequest(`${field} must be a whole number`, { field });
  if (exclusiveMin ? value <= min : value < min)
    throw badRequest(`${field} must be ${exclusiveMin ? 'more than' : 'at least'} ${min}`, { field });
  if (value > max) throw badRequest(`${field} must be ${max.toLocaleString('en-US')} or less`, { field });
  return integer ? value : Math.round(value * 1000) / 1000;
}
export function date(value, field) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))
    throw badRequest(`${field} must be a date like 2026-01-31`, { field });
  return value;
}
export function oneOf(value, field, allowed) {
  if (!allowed.includes(value)) throw badRequest(`${field} must be one of: ${allowed.join(', ')}`, { field });
  return value;
}
