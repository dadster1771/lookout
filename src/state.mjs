// What was last said about each store, and whether today deserves a notification.
// `today` is a date string: running twice in a day never counts as two days.
export function decide(prev, headline, today, settleDays = 3) {
  const s = { told: null, low: null, ...(prev || {}) };
  const out = (state, event = null) => ({ state, event });

  if (!headline) {
    if (!s.told) return out({ told: null, low: null });
    const low = step(s.low, today, 0);
    return low.days >= settleDays ? out({ told: null, low: null }) : out({ told: s.told, low });
  }
  const now = { depth: headline.depth, level: headline.level, on: today };
  if (!s.told) return out({ told: now, low: null }, { kind: 'start', from: null });
  if (now.depth > s.told.depth) return out({ told: now, low: null }, { kind: 'deeper', from: s.told.depth });
  if (now.depth === s.told.depth && now.level > s.told.level) return out({ told: now, low: null }, { kind: 'wider', from: s.told.depth });
  if (now.depth === s.told.depth) return out({ told: s.told, low: null });
  // Shallower is silence. Once it has clearly settled lower, that becomes the new reference
  // point, so the next real sale is not hidden behind an old peak.
  const low = step(s.low, today, now.depth);
  if (low.days >= settleDays && low.max > 0) return out({ told: { depth: low.max, level: now.level, on: today }, low: null });
  return out({ told: s.told, low });
}
function step(low, today, depth) {
  if (!low) return { days: 1, last: today, max: depth };
  if (low.last === today) return { ...low, max: Math.max(low.max, depth) };
  return { days: low.days + 1, last: today, max: Math.max(low.max, depth) };
}
