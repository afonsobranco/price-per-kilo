/* Price per Kilo: pure logic (no DOM). Parsing, unit maths, deals, comparison and break-even. */

export const APP_ID = 'price-per-kilo';
export const MAX_PRODUCTS = 6;
export const MIN_PRODUCTS = 2;

/* Every unit maps to a base unit of its kind: mass → kg, volume → l, count → unit. */
export const UNITS = {
  g: { kind: 'mass', factor: 0.001, label: 'g' },
  kg: { kind: 'mass', factor: 1, label: 'kg' },
  ml: { kind: 'volume', factor: 0.001, label: 'ml' },
  cl: { kind: 'volume', factor: 0.01, label: 'cl' },
  l: { kind: 'volume', factor: 1, label: 'l' },
  un: { kind: 'count', factor: 1, label: 'units' },
};

export const KINDS = {
  mass: { base: 'kg', per: '€/kg', name: 'weight', noun: 'kg' },
  volume: { base: 'l', per: '€/l', name: 'volume', noun: 'l' },
  count: { base: 'unit', per: '€/unit', name: 'count', noun: 'unit' },
};

/* Deal types. `pt` is the wording on Portuguese shelf labels. */
export const DEALS = {
  none: { label: 'No deal', pt: '' },
  pct: { label: '% off', pt: 'Desconto %' },
  eur: { label: '€ off', pt: 'Desconto €' },
  xy: { label: 'Buy X, pay Y', pt: 'Leve X pague Y' },
  second: { label: '2nd unit −N%', pt: '2.ª unidade a −N%' },
  nfor: { label: 'N for X €', pt: 'N por X €' },
  card: { label: 'Card credit %', pt: 'Desconto em cartão' },
};

/* ---------- Parsing ---------- */

/* Accepts "1,29", "1.29", " 1,29 € ", "1.299,50", "1,299.50". Returns NaN for empty or junk. */
export function parseNum(raw) {
  if (raw == null) return NaN;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  let s = String(raw).replace(/[\s  €%]/g, '');
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // Both present: the later one is the decimal mark, the other groups thousands.
    const dec = lastComma > lastDot ? ',' : '.';
    const grp = dec === ',' ? '.' : ',';
    s = s.split(grp).join('');
    if (dec === ',') s = s.replace(',', '.');
  } else if (lastComma >= 0) {
    if ((s.match(/,/g) || []).length > 1) return NaN;
    s = s.replace(',', '.');
  } else if ((s.match(/\./g) || []).length > 1) {
    return NaN;
  }
  if (!/^\d*\.?\d*$/.test(s) || s === '.') return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const isInt = (n) => Number.isFinite(n) && Math.abs(n - Math.round(n)) < 1e-9;

/* Field ranges: anything outside them is rejected with a message, never clamped. */
export const LIMITS = { price: 100000, size: 1000000, pack: 1000 };

/* What is wrong with a typed value: 'nan' (not a number), 'low' (0 or negative) or null (fine). */
export function numProblem(raw) {
  const t = String(raw ?? '').trim();
  const neg = /^[-−–]/.test(t);
  const n = parseNum(neg ? t.slice(1) : t);
  if (!Number.isFinite(n)) return 'nan';
  if (neg || n <= 0) return 'low';
  return null;
}

/* ---------- Formatting (pt-PT) ---------- */

const nf = {};
function fmtFixed(n, d) {
  if (!nf[d]) nf[d] = new Intl.NumberFormat('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
  return nf[d].format(n).replace(/ /g, ' ');
}
/* Unit prices: 2 decimals, 3 below 0,10 so cheap items still differ. */
export function fmtPrice(n) {
  if (!Number.isFinite(n)) return '–';
  const d = Math.abs(n) > 0 && Math.abs(n) < 0.1 ? 3 : 2;
  return fmtFixed(n, d) + ' €';
}
/* Money: always 2 decimals. Amounts that would round to 0,00 read "< 0,01 €" instead of a misleading zero. */
export function fmtMoney(n) {
  if (!Number.isFinite(n)) return '–';
  if (n > 0 && n < 0.005) return '<\u00a0' + fmtFixed(0.01, 2) + '\u00a0€';
  return fmtFixed(n, 2) + '\u00a0€';
}
export function fmtUnitPrice(n, kind) { return fmtPrice(n) + '/' + KINDS[kind].noun; }
export function fmtPct(n) {
  if (!Number.isFinite(n)) return '–';
  const d = n < 10 ? 1 : 0;
  return fmtFixed(n, d).replace(/,0$/, '') + '%';
}
/* "% cheaper" can't honestly reach 100: anything from 99,5 up reads "over 99%". */
export const PCT_CHEAPER_CAP = 99;
export function fmtCheaper(n) {
  if (!Number.isFinite(n)) return '–';
  return n >= PCT_CHEAPER_CAP + 0.5 ? `over ${PCT_CHEAPER_CAP}%` : fmtPct(n);
}
/* "% more" has no ceiling, so very large figures read "over 999%". */
export const PCT_MORE_CAP = 999;
export function fmtMore(n) {
  if (!Number.isFinite(n)) return '–';
  return n > PCT_MORE_CAP ? `over ${fmtFixed(PCT_MORE_CAP, 0)}%` : fmtPct(n);
}
/* Plain number, up to 3 decimals, no trailing zeros. */
export function fmtNum(n, max = 3) {
  if (!Number.isFinite(n)) return '–';
  return new Intl.NumberFormat('pt-PT', { maximumFractionDigits: max, useGrouping: 'always' }).format(n).replace(/ /g, ' ');
}
/* A base quantity in a friendly unit: 0.33 l → "33 cl"? Keep it simple: < 1 kg → g, < 1 l → ml. */
export function fmtQty(base, kind) {
  if (!Number.isFinite(base)) return '–';
  if (kind === 'mass') return base < 1 ? fmtNum(base * 1000, 1) + ' g' : fmtNum(base) + ' kg';
  if (kind === 'volume') return base < 1 ? fmtNum(base * 1000, 1) + ' ml' : fmtNum(base) + ' l';
  return fmtNum(base) + (Math.abs(base - 1) < 1e-9 ? ' unit' : ' units');
}

/* ---------- Products ---------- */

export function blankProduct(unit = 'g') {
  return { id: Math.random().toString(36).slice(2, 9), name: '', price: '', size: '', unit, packOn: false, pack: '', deal: { type: 'none', a: '', b: '', counts: true } };
}

/* Deal maths on one shelf item of price P.
   Returns { ok, perItem, minBuy, paid, credit, note } or { ok:false, reason } when the deal's fields aren't usable yet.
   perItem: what one item effectively costs when you buy minBuy of them. */
export function applyDeal(P, deal) {
  const d = deal || { type: 'none' };
  const a = parseNum(d.a), b = parseNum(d.b);
  const hasP = Number.isFinite(P) && P > 0;
  switch (d.type) {
    case 'pct':
      if (!hasP) return { ok: false, reason: 'price' };
      if (!(a > 0 && a <= 100)) return { ok: false, reason: 'Enter a discount between 0 and 100%.' };
      return { ok: true, perItem: P * (1 - a / 100), minBuy: 1 };
    case 'eur':
      if (!hasP) return { ok: false, reason: 'price' };
      if (!(a > 0)) return { ok: false, reason: 'Enter the amount off.' };
      if (a > P) return { ok: false, reason: 'The amount off is more than the price.' };
      return { ok: true, perItem: P - a, minBuy: 1 };
    case 'xy':
      if (!hasP) return { ok: false, reason: 'price' };
      if (!(isInt(a) && a >= 2 && isInt(b) && b >= 1)) return { ok: false, reason: 'Enter whole numbers, e.g. buy 3 pay 2.' };
      if (b >= a) return { ok: false, reason: '“Pay” must be less than “buy”.' };
      return { ok: true, perItem: (P * b) / a, minBuy: a, paid: P * b };
    case 'second':
      if (!hasP) return { ok: false, reason: 'price' };
      if (!(a > 0 && a <= 100)) return { ok: false, reason: 'Enter the 2nd unit discount (0–100%).' };
      return { ok: true, perItem: (P * (2 - a / 100)) / 2, minBuy: 2, paid: P * (2 - a / 100) };
    case 'nfor':
      if (!(isInt(a) && a >= 1 && b > 0)) return { ok: false, reason: 'Enter how many and the total, e.g. 3 for 5 €.' };
      return { ok: true, perItem: b / a, minBuy: a, paid: b };
    case 'card': {
      if (!hasP) return { ok: false, reason: 'price' };
      if (!(a > 0 && a <= 100)) return { ok: false, reason: 'Enter the card credit (0–100%).' };
      const credit = P * a / 100;
      return { ok: true, perItem: d.counts === false ? P : P - credit, minBuy: 1, credit, creditCounted: d.counts !== false };
    }
    default:
      if (!hasP) return { ok: false, reason: 'price' };
      return { ok: true, perItem: P, minBuy: 1 };
  }
}

/* The shelf price a product would need (with the same deal) so that one item effectively costs `target`.
   For "N for X €" it is the bundle total instead. Returns { value, bundle } or null. */
export function priceForTarget(target, deal) {
  const d = deal || { type: 'none' };
  const a = parseNum(d.a), b = parseNum(d.b);
  let v;
  switch (d.type) {
    case 'pct': v = a >= 100 ? NaN : target / (1 - a / 100); break;
    case 'eur': v = target + a; break;
    case 'xy': v = (target * a) / b; break;
    case 'second': v = a >= 200 ? NaN : (target * 2) / (2 - a / 100); break;
    case 'nfor': return Number.isFinite(target * a) ? { value: target * a, bundle: a } : null;
    case 'card': v = d.counts === false ? target : (a >= 100 ? NaN : target / (1 - a / 100)); break;
    default: v = target;
  }
  return Number.isFinite(v) ? { value: v, bundle: 0 } : null;
}

/* Sanity limits for a unit price (€ per kg or l). Beyond them the numbers are possible but usually a typo
   in the quantity or the unit (1 g instead of 1 kg), so the UI shows a visible warning. Never blocks. */
export const SANITY = { maxUnit: 1000, minUnit: 0.02, ratio: 20 };

/* Evaluate one product. Returns an object describing it, with `status`:
   'empty' (nothing typed), 'incomplete' (missing price/quantity), 'invalid' (bad value), 'deal' (deal fields unusable and
   no regular price to fall back on) or 'ok'. When the deal's fields are unusable but there is a price, the status is 'ok' at the
   regular price and `dealError` says why the deal was left out. */
export function evaluate(p) {
  const unit = UNITS[p.unit] ? p.unit : 'g';
  const kind = UNITS[unit].kind;
  const P = parseNum(p.price);
  const size = parseNum(p.size);
  const packRaw = p.packOn ? parseNum(p.pack) : 1;
  const pack = p.packOn && !String(p.pack ?? '').trim() ? 1 : packRaw;
  const dealType = p.deal && DEALS[p.deal.type] ? p.deal.type : 'none';
  const out = { id: p.id, kind, unit, price: P, size, pack, dealType, status: 'ok', problems: [] };

  const priceTyped = String(p.price ?? '').trim() !== '';
  const sizeTyped = String(p.size ?? '').trim() !== '';
  if (!priceTyped && !sizeTyped && dealType === 'none') { out.status = 'empty'; return out; }

  const bad = (field, msg) => out.problems.push({ field, msg });
  if (priceTyped) {
    const k = numProblem(p.price);
    if (k === 'nan') bad('price', 'Price isn’t a number.');
    else if (k === 'low') bad('price', 'Price must be above 0.');
    else if (P > LIMITS.price) bad('price', `Price must be ${fmtNum(LIMITS.price)} € or less.`);
  }
  if (sizeTyped) {
    const k = numProblem(p.size);
    if (k === 'nan') bad('size', 'Quantity isn’t a number.');
    else if (k === 'low') bad('size', 'Quantity must be above 0.');
    else if (size > LIMITS.size) bad('size', `Quantity must be ${fmtNum(LIMITS.size)} or less.`);
  }
  if (p.packOn && String(p.pack ?? '').trim()) {
    const k = numProblem(p.pack);
    if (k === 'nan') bad('pack', 'Pack count isn’t a number.');
    else if (k === 'low') bad('pack', 'Pack count must be above 0.');
    else if (!isInt(pack)) bad('pack', 'Pack count must be a whole number.');
    else if (pack > LIMITS.pack) bad('pack', `Pack count must be ${fmtNum(LIMITS.pack)} or less.`);
  }
  if (out.problems.length) { out.status = 'invalid'; return out; }

  const priceOptional = dealType === 'nfor';
  if ((!priceTyped && !priceOptional) || !sizeTyped) {
    out.status = 'incomplete';
    out.missing = [!priceTyped && !priceOptional ? 'price' : null, !sizeTyped ? 'quantity' : null].filter(Boolean);
    return out;
  }

  out.qty = pack * size * UNITS[unit].factor; // base units in one shelf item
  let deal = applyDeal(priceTyped ? P : NaN, p.deal);
  if (!deal.ok) {
    if (deal.reason === 'price') { out.status = 'incomplete'; out.missing = ['price']; return out; }
    out.dealError = deal.reason;
    // The deal's fields aren't usable yet: compare at the regular price if there is one.
    if (!priceTyped) { out.status = 'deal'; return out; }
    deal = { ok: true, perItem: P, minBuy: 1 };
  }
  out.deal = deal;
  out.perItem = deal.perItem;
  out.unitPrice = deal.perItem / out.qty;
  out.regularUnit = priceTyped ? P / out.qty : NaN;
  if (kind !== 'count') {
    if (out.unitPrice > SANITY.maxUnit) out.extreme = 'high';
    else if (out.unitPrice > 0 && out.unitPrice < SANITY.minUnit) out.extreme = 'low';
  }
  out.multibuy = deal.minBuy > 1;
  return out;
}

/* Compare a list of products (raw state). Returns:
   { evals, kind, compared: [ids sorted cheapest first], excluded: [ids of other kinds], winner, ties, message, rows } */
export function compare(products) {
  const evals = products.map(evaluate);
  const ok = evals.filter(e => e.status === 'ok');
  const res = { evals, ok: ok.length, kind: null, ranked: [], excluded: [], winnerIds: [], status: 'waiting' };
  if (ok.length < 2) { res.status = 'waiting'; return res; }

  // Pick the kind that most products use; ties go to the first product's kind.
  const counts = {};
  ok.forEach(e => { counts[e.kind] = (counts[e.kind] || 0) + 1; });
  let kind = ok[0].kind;
  for (const k of Object.keys(counts)) if (counts[k] > counts[kind]) kind = k;
  res.kind = kind;
  const same = ok.filter(e => e.kind === kind);
  res.excluded = ok.filter(e => e.kind !== kind).map(e => e.id);
  if (same.length < 2) { res.status = 'mixed'; res.kinds = [...new Set(ok.map(e => e.kind))]; return res; }

  const ranked = [...same].sort((x, y) => x.unitPrice - y.unitPrice);
  const best = ranked[0].unitPrice;
  const tol = (v) => Math.abs(v - best) <= Math.max(1e-9, best * 1e-6);
  res.winnerIds = ranked.filter(e => tol(e.unitPrice)).map(e => e.id);
  res.allTied = res.winnerIds.length === ranked.length;
  res.status = res.excluded.length ? 'partial' : 'ok';
  const winner = ranked[0];
  res.winnerId = winner.id;
  const worst = ranked[ranked.length - 1];
  const ratio = best > 0 ? worst.unitPrice / best : Infinity;
  res.ratio = ratio;
  res.ratioWarn = !res.allTied && ratio >= SANITY.ratio ? { highId: worst.id, lowId: winner.id, ratio } : null;
  res.ranked = ranked.map((e, i) => {
    const row = { id: e.id, unitPrice: e.unitPrice, tied: tol(e.unitPrice), rank: i };
    if (row.tied) {
      const nextUp = ranked.find(o => !tol(o.unitPrice));
      if (nextUp) row.cheaperPct = (nextUp.unitPrice - e.unitPrice) / nextUp.unitPrice * 100;
      return row;
    }
    row.morePct = (e.unitPrice - best) / best * 100;      // how much more this costs per base unit
    row.cheaperPct = (e.unitPrice - best) / e.unitPrice * 100; // how much cheaper the winner is than this
    row.diffPerBase = e.unitPrice - best;
    // Same quantity as one item of this product.
    row.sameQty = e.qty;
    row.winnerCostSameQty = best * e.qty;
    row.thisCostSameQty = e.perItem;
    row.saved = row.thisCostSameQty - row.winnerCostSameQty;
    // Break-even: shelf price (with this product's own deal) that matches the winner.
    const p = products.find(x => x.id === e.id);
    row.breakEven = priceForTarget(best * e.qty, e.dealError ? null : p.deal);
    return row;
  });
  return res;
}

/* ---------- State and history ---------- */

export function normalizeState(s) {
  const out = { v: 1, title: '', products: [] };
  if (s && typeof s === 'object') {
    out.title = typeof s.title === 'string' ? s.title.slice(0, 80) : '';
    if (Array.isArray(s.products)) {
      out.products = s.products.slice(0, MAX_PRODUCTS).map(p => {
        const b = blankProduct();
        if (!p || typeof p !== 'object') return b;
        const str = (v) => (typeof v === 'string' || typeof v === 'number') ? String(v).slice(0, 40) : '';
        const deal = p.deal && typeof p.deal === 'object' ? p.deal : {};
        return {
          id: typeof p.id === 'string' && p.id ? p.id.slice(0, 20) : b.id,
          name: typeof p.name === 'string' ? p.name.slice(0, 60) : '',
          price: str(p.price), size: str(p.size),
          unit: UNITS[p.unit] ? p.unit : 'g',
          packOn: !!p.packOn, pack: str(p.pack),
          deal: { type: DEALS[deal.type] ? deal.type : 'none', a: str(deal.a), b: str(deal.b), counts: deal.counts !== false },
        };
      });
    }
  }
  while (out.products.length < MIN_PRODUCTS) out.products.push(blankProduct(out.products[0]?.unit || 'g'));
  // Ids must be unique.
  const seen = new Set();
  out.products.forEach(p => { while (seen.has(p.id)) p.id = blankProduct().id; seen.add(p.id); });
  return out;
}

export const letter = (i) => 'ABCDEF'[i] || String(i + 1);
export const displayName = (p, i) => (p.name && p.name.trim()) || 'Product ' + letter(i);

/* A short line for the history list, e.g. "Olive oil: Brand A wins, 7,98 €/l". */
export function summarize(state, res) {
  if (!res || !res.ranked.length) return null;
  const idx = (id) => state.products.findIndex(p => p.id === id);
  const name = (id) => displayName(state.products[idx(id)], idx(id));
  const winners = res.winnerIds.map(name);
  const unit = fmtUnitPrice(res.ranked[0].unitPrice, res.kind);
  const title = state.title.trim() || res.ranked.map(r => name(r.id)).join(' vs ');
  let verdict;
  if (res.allTied) verdict = `${winners.join(' and ')} cost the same, ${unit}`;
  else if (winners.length > 1) verdict = `${winners.join(' and ')} tie, ${unit}`;
  else verdict = `${winners[0]} wins, ${unit}`;
  const rest = res.ranked.filter(r => !r.tied);
  const others = rest.slice(0, 2).map(r => `${name(r.id)} ${fmtUnitPrice(r.unitPrice, res.kind)}`);
  if (rest.length > 2) others.push(`${rest.length - 2} more`);
  const second = res.ranked.find(r => !r.tied);
  const detail = others.length ? `vs ${others.join(', ')}` + (second ? ` · ${fmtCheaper(second.cheaperPct)} cheaper` : '') : '';
  return { title, verdict, detail, text: `${title}: ${verdict}` };
}

export const HISTORY_MAX = 30;
export function normalizeHistory(h) {
  if (!Array.isArray(h)) return [];
  return h.filter(e => e && typeof e === 'object' && typeof e.text === 'string' && Number.isFinite(e.at))
    .slice(0, HISTORY_MAX)
    .map(e => ({ id: String(e.id || Math.random().toString(36).slice(2, 9)), at: e.at, title: String(e.title || ''), verdict: String(e.verdict || ''), detail: String(e.detail || ''), text: e.text, state: e.state && typeof e.state === 'object' ? e.state : null }));
}
