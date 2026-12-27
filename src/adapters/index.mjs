// A new store is one adapter returning the same shape, plus one entry in config/watches.json.
import * as aritzia from './aritzia.mjs';
import { adapter } from './gapinc.mjs';
import * as shopify from './shopify.mjs';
export const adapters = { aritzia, oldnavy: adapter('oldnavy'), gap: adapter('gap'), banana: adapter('banana'), athleta: adapter('athleta'), shopify };
