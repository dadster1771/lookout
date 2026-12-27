// Offers stack multiplicatively: 50% then an extra 20% is 60% off, never 70%. Halves round down,
// so the number shown is never better than the real one.
export const stack = (...parts) => Math.floor((1 - parts.reduce((left, p) => left * (1 - p / 100), 1)) * 100 + 1e-6);

// Reads store wording such as "Hot Deal + Extra 15% Off $80+".
// An extra with strings attached (a spend minimum, a code, a card) is reported to the
// reader but never added to the percentage, because most purchases would not get it.
export function parseOffer(text = '') {
  const t = String(text).replace(/\s+/g, ' ').trim();
  const extraMatch = t.match(/(?:extra|additional)\s+(\d{1,2})\s?%(?:\s*off)?(.*)$/i);
  let extra = null, rest = t;
  if (extraMatch) {
    const tail = extraMatch[2].trim();
    const conditional = /\$|\bspend\b|\bcode\b|\bcard|\bmember|\bminimum\b|\bwhen you\b|\bwith\b|\bin-?store\b|\bapp\b|\bsign/i.test(tail);
    extra = { pct: +extraMatch[1], conditional, text: ('Extra ' + extraMatch[1] + '% off ' + tail.replace(/^off\s*/i, '')).trim() };
    rest = t.slice(0, extraMatch.index);
  }
  // "40% Off Taken at Checkout" on a full price tag is the same promise as "Extra 40% off at checkout".
  const till = !extra && rest.match(/^(\d{1,2})\s?% off (?:taken|applied) at checkout$/i);
  if (till) { extra = { pct: +till[1], conditional: false, text: `Extra ${till[1]}% off` }; rest = ''; }
  const upTo = /up to\s+\d{1,2}\s?%/i.test(rest);
  const base = rest.match(/(\d{1,2})\s?%\s*off/i);
  return { pct: base && !upTo ? +base[1] : null, upTo, extra, clearance: /clearance|final sale/i.test(t), text: t };
}

// What the till asks for once an unconditional extra has come off.
export const atTill = (price, extra) => (extra && !extra.conditional ? Math.round(price * (100 - extra.pct)) / 100 : price);
export const effective = (pct, extra) => (extra && !extra.conditional ? stack(pct, extra.pct) : pct);

// The store's own stated price pair must agree with its own stated percentage.
// If it does not, the record is dropped rather than guessed at.
export function checkedPct(price, regular, stated) {
  if (!(price > 0) || !(regular > 0) || price > regular) return null;
  const real = (1 - price / regular) * 100;
  if (stated == null || stated === '') return price === regular ? 0 : null;
  return Math.abs(real - Number(stated)) <= 1.01 ? Number(stated) : null;
}
