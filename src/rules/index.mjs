// Each rule takes (rule, snapshot) and returns { listed, headline }.
// new_release, keyword and restock can be added here without touching stores or state.
import { saleDepth } from './sale-depth.mjs';
export const rules = { sale_depth: saleDepth };
