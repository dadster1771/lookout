// A new store is one adapter returning the same shape, plus one entry in config/watches.json.
import * as aritzia from './aritzia.mjs';
import * as oldnavy from './oldnavy.mjs';
export const adapters = { aritzia, oldnavy };
