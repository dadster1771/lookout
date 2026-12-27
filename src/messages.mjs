import { describeScope } from './rules/sale-depth.mjs';

const pctText = h => (h.extra ? `${h.base}% off, plus an extra ${h.extra.pct}%` : `${h.depth}% off`);
const n = x => x.toLocaleString('en-CA');

export function headlineText(watch, headline) {
  if (!headline) return null;
  if (watch.rule.mode === 'breadth') return `${pctText(headline)} ${describeScope(headline)}`;
  return `Up to ${headline.depth}% off`;
}

export function compose(watch, headline, event, snap, styleCount) {
  const { depth } = headline, wide = watch.rule.mode === 'breadth';
  const scope = wide ? describeScope(headline) : 'women\'s clothing';
  const total = headline.extra ? ` That works out to ${depth}% off.` : '';
  const count = `${n(styleCount)} styles at ${watch.rule.threshold}% off or more.`;
  const note = snap.notes?.length ? ` ${snap.notes[0]}.` : '';
  let title;
  if (event.kind === 'deeper') title = `${watch.name}: now ${wide ? '' : 'up to '}${depth}% off, up from ${event.from}%`;
  else if (event.kind === 'wider') title = `${watch.name}: the ${depth}% off sale got bigger`;
  else title = wide ? `${watch.name}: ${pctText(headline)} ${scope}` : `${watch.name} sale: up to ${depth}% off`;
  const lead = wide && event.kind !== 'start' ? `${pctText(headline)[0].toUpperCase()}${pctText(headline).slice(1)} ${scope}. ` : '';
  return { title, body: `${lead}${count}${total}${note}`.trim() };
}
