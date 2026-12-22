import { randomHex } from './auth.js';
import { badRequest, num } from './errors.js';

/**
 * Simulated payment provider: every charge is approved and no money moves.
 * To go live, replace `charge` with calls to a real gateway. A real gateway is
 * asynchronous, so authorise before the order transaction and capture after it.
 */
export const simulatedProvider = {
  name: 'simulated',
  charge({ method, amountCents, tenderedCents }) {
    if (method === 'cash') {
      const tendered = tenderedCents == null ? amountCents : num(tenderedCents, 'מזומן שהתקבל', { integer: true, max: Number.MAX_SAFE_INTEGER });
      if (tendered < amountCents) throw badRequest('הסכום שהתקבל נמוך מהסכום לתשלום', { field: 'tenderedCents' });
      return { reference: `CASH-${randomHex(4).toUpperCase()}`, tenderedCents: tendered, changeCents: tendered - amountCents };
    }
    return { reference: `SIM-${method.toUpperCase()}-${randomHex(5).toUpperCase()}`, tenderedCents: null, changeCents: null };
  },
};
