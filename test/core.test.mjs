// Run: node test/core.test.mjs
import assert from 'node:assert/strict';
import * as C from '../core.js';

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} ${a} ≠ ${b}`);
const P = (o) => ({ ...C.blankProduct(), ...o, deal: { type: 'none', a: '', b: '', counts: true, ...(o.deal || {}) } });
const unitPrice = (o) => C.evaluate(P(o)).unitPrice;

/* Parsing */
t('parseNum: comma and dot decimals', () => {
  near(C.parseNum('1,29'), 1.29);
  near(C.parseNum('1.29'), 1.29);
  near(C.parseNum(' 2,49 € '), 2.49);
  near(C.parseNum('1.299,50'), 1299.5);
  near(C.parseNum('1,299.50'), 1299.5);
  near(C.parseNum('0,5'), 0.5);
  near(C.parseNum(',5'), 0.5);
  near(C.parseNum('3,'), 3);
  near(C.parseNum('25%'), 25);
  assert.ok(Number.isNaN(C.parseNum('')));
  assert.ok(Number.isNaN(C.parseNum('abc')));
  assert.ok(Number.isNaN(C.parseNum('1,2,3')));
  assert.ok(Number.isNaN(C.parseNum('1.2.3')));
  assert.ok(Number.isNaN(C.parseNum('-1')));
  assert.ok(Number.isNaN(C.parseNum(',')));
});

/* Units */
t('mass: g and kg → €/kg', () => {
  near(unitPrice({ price: '2,49', size: '500', unit: 'g' }), 4.98);
  near(unitPrice({ price: '3', size: '1', unit: 'kg' }), 3);
  near(unitPrice({ price: '1,20', size: '0,25', unit: 'kg' }), 4.8);
});
t('volume: ml, cl and l → €/l', () => {
  near(unitPrice({ price: '5,99', size: '750', unit: 'ml' }), 5.99 / 0.75);
  near(unitPrice({ price: '0,99', size: '33', unit: 'cl' }), 3);
  near(unitPrice({ price: '0,60', size: '1,5', unit: 'l' }), 0.4);
});
t('count: units → €/unit', () => {
  near(unitPrice({ price: '2,40', size: '12', unit: 'un' }), 0.2);
});
t('conversions between units of one kind compare equal', () => {
  near(unitPrice({ price: '1', size: '1000', unit: 'g' }), unitPrice({ price: '1', size: '1', unit: 'kg' }));
  near(unitPrice({ price: '1', size: '100', unit: 'cl' }), unitPrice({ price: '1', size: '1000', unit: 'ml' }));
  near(unitPrice({ price: '1', size: '100', unit: 'cl' }), unitPrice({ price: '1', size: '1', unit: 'l' }));
});

/* Packs */
t('packs N × size', () => {
  const e = C.evaluate(P({ price: '4,50', size: '33', unit: 'cl', packOn: true, pack: '6' }));
  near(e.qty, 1.98);
  near(e.unitPrice, 4.5 / 1.98);
  near(unitPrice({ price: '3', size: '125', unit: 'g', packOn: true, pack: '4' }), 6);
  // Empty pack count means 1; pack off ignores the count.
  near(unitPrice({ price: '3', size: '125', unit: 'g', packOn: true, pack: '' }), 24);
  near(unitPrice({ price: '3', size: '125', unit: 'g', packOn: false, pack: '4' }), 24);
  assert.equal(C.evaluate(P({ price: '3', size: '125', unit: 'g', packOn: true, pack: '0' })).status, 'invalid');
});

/* Deals, checked by hand */
t('% off: 4,00 € −25% for 1 kg = 3,00 €/kg', () => {
  near(unitPrice({ price: '4', size: '1', unit: 'kg', deal: { type: 'pct', a: '25' } }), 3);
});
t('€ off: 2,00 € −0,50 € for 500 g = 3,00 €/kg', () => {
  near(unitPrice({ price: '2', size: '500', unit: 'g', deal: { type: 'eur', a: '0,5' } }), 3);
  const over = C.evaluate(P({ price: '2', size: '500', unit: 'g', deal: { type: 'eur', a: '3' } }));
  assert.ok(over.dealError);
  near(over.unitPrice, 4);
});
t('leve 3 pague 2: 1,50 € for 1 l = 1,00 €/l, buy 3, pay 3,00 €', () => {
  const e = C.evaluate(P({ price: '1,50', size: '1', unit: 'l', deal: { type: 'xy', a: '3', b: '2' } }));
  near(e.unitPrice, 1);
  near(e.regularUnit, 1.5);
  assert.equal(e.deal.minBuy, 3);
  near(e.deal.paid, 3);
  assert.ok(e.multibuy);
  assert.ok(C.evaluate(P({ price: '1', size: '1', unit: 'l', deal: { type: 'xy', a: '2', b: '2' } })).dealError);
  assert.ok(C.evaluate(P({ price: '1', size: '1', unit: 'l', deal: { type: 'xy', a: '2,5', b: '1' } })).dealError);
});
t('2.ª unidade −50%: 2,00 € for 500 g = 3,00 €/kg, buy 2', () => {
  const e = C.evaluate(P({ price: '2', size: '500', unit: 'g', deal: { type: 'second', a: '50' } }));
  near(e.unitPrice, 3);
  assert.equal(e.deal.minBuy, 2);
  near(e.deal.paid, 3);
  // −70% on 10 €: (10 + 3) / 2 = 6,50 € each
  near(C.evaluate(P({ price: '10', size: '1', unit: 'un', deal: { type: 'second', a: '70' } })).perItem, 6.5);
});
t('3 por 5 € of 200 g = 8,333 €/kg, buy 3; price optional', () => {
  const e = C.evaluate(P({ price: '', size: '200', unit: 'g', deal: { type: 'nfor', a: '3', b: '5' } }));
  assert.equal(e.status, 'ok');
  near(e.unitPrice, 5 / 3 / 0.2);
  assert.equal(e.deal.minBuy, 3);
  assert.ok(Number.isNaN(e.regularUnit));
});
t('card credit 10% on 5,00 € for 1 l: counted = 4,50 €/l, not counted = 5,00 €/l', () => {
  const on = C.evaluate(P({ price: '5', size: '1', unit: 'l', deal: { type: 'card', a: '10', counts: true } }));
  near(on.unitPrice, 4.5);
  near(on.deal.credit, 0.5);
  const off = C.evaluate(P({ price: '5', size: '1', unit: 'l', deal: { type: 'card', a: '10', counts: false } }));
  near(off.unitPrice, 5);
  near(off.deal.credit, 0.5);
});
t('incomplete deal fields: compared at the regular price, break-even without the deal', () => {
  const e = C.evaluate(P({ price: '2', size: '1', unit: 'kg', deal: { type: 'pct', a: '' } }));
  assert.equal(e.status, 'ok');
  assert.ok(e.dealError);
  near(e.unitPrice, 2);
  const r = C.compare([P({ id: 'a', price: '1', size: '1', unit: 'kg' }), P({ id: 'b', price: '2', size: '1', unit: 'kg', deal: { type: 'pct', a: '' } })]);
  near(r.ranked[1].breakEven.value, 1);
  // "N for X €" with no price and unusable fields can't be compared.
  assert.equal(C.evaluate(P({ size: '1', unit: 'kg', deal: { type: 'nfor', a: '3', b: '' } })).status, 'deal');
});

/* Zero and empty */
t('empty, zero and incomplete', () => {
  assert.equal(C.evaluate(P({})).status, 'empty');
  assert.equal(C.evaluate(P({ price: '0', size: '1' })).status, 'invalid');
  assert.equal(C.evaluate(P({ price: '1', size: '0' })).status, 'invalid');
  assert.equal(C.evaluate(P({ price: '1,5' })).status, 'incomplete');
  assert.deepEqual(C.evaluate(P({ price: '1,5' })).missing, ['quantity']);
  assert.equal(C.evaluate(P({ size: '500' })).status, 'incomplete');
  assert.equal(C.evaluate(P({ price: 'x', size: '1' })).status, 'invalid');
});

/* Comparison */
const A = P({ id: 'a', price: '2,49', size: '500', unit: 'g' });   // 4,98 €/kg
const B = P({ id: 'b', price: '5,50', size: '1', unit: 'kg' });    // 5,50 €/kg
t('winner, % cheaper and money saved for the same quantity', () => {
  const r = C.compare([B, A]);
  assert.equal(r.status, 'ok');
  assert.equal(r.kind, 'mass');
  assert.deepEqual(r.winnerIds, ['a']);
  const rowB = r.ranked.find(x => x.id === 'b');
  near(rowB.cheaperPct, 0.52 / 5.5 * 100);
  near(rowB.morePct, 0.52 / 4.98 * 100);
  near(rowB.sameQty, 1);
  near(rowB.winnerCostSameQty, 4.98);
  near(rowB.saved, 0.52);
});
t('break-even: plain, % off, leve 3 pague 2, 2.ª −50%, N por X, card', () => {
  near(C.compare([A, B]).ranked[1].breakEven.value, 4.98);
  const Bp = { ...B, deal: { type: 'pct', a: '5', b: '', counts: true } }; // 5,225 €/kg, still loses
  const be = C.compare([A, Bp]).ranked[1].breakEven.value;
  near(be, 4.98 / 0.95);
  near(be * 0.95, 4.98);
  const Bxy = { ...P({ id: 'b', price: '9', size: '1', unit: 'kg' }), deal: { type: 'xy', a: '3', b: '2', counts: true } }; // 6 €/kg
  near(C.compare([A, Bxy]).ranked[1].breakEven.value, 4.98 * 3 / 2);
  const B2 = { ...P({ id: 'b', price: '8', size: '1', unit: 'kg' }), deal: { type: 'second', a: '50', b: '', counts: true } }; // 6 €/kg
  near(C.compare([A, B2]).ranked[1].breakEven.value, 4.98 * 2 / 1.5);
  const Bn = { ...P({ id: 'b', price: '', size: '1', unit: 'kg' }), deal: { type: 'nfor', a: '2', b: '12', counts: true } }; // 6 €/kg
  const ben = C.compare([A, Bn]).ranked[1].breakEven;
  near(ben.value, 9.96);
  assert.equal(ben.bundle, 2);
  const Bc = { ...P({ id: 'b', price: '6', size: '1', unit: 'kg' }), deal: { type: 'card', a: '10', b: '', counts: false } };
  near(C.compare([A, Bc]).ranked[1].breakEven.value, 4.98);
  const Bc2 = { ...Bc, deal: { ...Bc.deal, counts: true } }; // 5,40 €/kg
  near(C.compare([A, Bc2]).ranked[1].breakEven.value, 4.98 / 0.9);
});
t('deals change the winner', () => {
  const Bd = { ...B, deal: { type: 'xy', a: '2', b: '1', counts: true } }; // 2,75 €/kg
  assert.deepEqual(C.compare([A, Bd]).winnerIds, ['b']);
});
t('ties', () => {
  const r = C.compare([A, P({ id: 'c', price: '4,98', size: '1', unit: 'kg' })]);
  assert.deepEqual(r.winnerIds.sort(), ['a', 'c']);
  assert.ok(r.allTied);
});
t('mixed incompatible units', () => {
  const L = P({ id: 'l', price: '3', size: '1', unit: 'l' });
  const r = C.compare([A, L]);
  assert.equal(r.status, 'mixed');
  assert.deepEqual(r.kinds.sort(), ['mass', 'volume']);
  const r3 = C.compare([A, L, B]);
  assert.equal(r3.status, 'partial');
  assert.deepEqual(r3.excluded, ['l']);
  assert.deepEqual(r3.winnerIds, ['a']);
  const r4 = C.compare([L, A, B]); // majority wins over first
  assert.equal(r4.kind, 'mass');
});
t('waiting until two products are complete', () => {
  assert.equal(C.compare([A, P({ id: 'z' })]).status, 'waiting');
});
t('six products, ranked cheapest first', () => {
  const six = [7, 3, 5, 9, 4, 6].map((x, i) => P({ id: 'p' + i, price: String(x), size: '1', unit: 'kg' }));
  const r = C.compare(six);
  assert.deepEqual(r.ranked.map(x => x.unitPrice), [3, 4, 5, 6, 7, 9]);
  assert.deepEqual(r.winnerIds, ['p1']);
  near(r.ranked[5].cheaperPct, 6 / 9 * 100);
});

/* Formatting */
t('pt-PT formatting', () => {
  assert.equal(C.fmtUnitPrice(7.98, 'mass'), '7,98 €/kg');
  assert.equal(C.fmtUnitPrice(7.98, 'volume'), '7,98 €/l');
  assert.equal(C.fmtUnitPrice(0.045, 'count'), '0,045 €/unit');
  assert.equal(C.fmtMoney(1234.5).replace(/\s/g, ' '), '1 234,50 €');
  assert.equal(C.fmtPct(9.4545), '9,5%');
  assert.equal(C.fmtPct(12.4), '12%');
  assert.equal(C.fmtQty(1.98, 'volume'), '1,98 l');
  assert.equal(C.fmtQty(0.5, 'mass'), '500 g');
});

/* State + history */
t('normalizeState pads to 2 products and caps at 6', () => {
  assert.equal(C.normalizeState(null).products.length, 2);
  assert.equal(C.normalizeState({ products: Array(9).fill({}) }).products.length, 6);
  const s = C.normalizeState({ products: [{ id: 'x', unit: 'zz', deal: { type: 'bogus' } }, { id: 'x' }] });
  assert.equal(s.products[0].unit, 'g');
  assert.equal(s.products[0].deal.type, 'none');
  assert.notEqual(s.products[0].id, s.products[1].id);
});
t('summary line', () => {
  const st = { title: 'Olive oil', products: [P({ id: 'a', name: 'Brand A', price: '7,98', size: '1', unit: 'l' }), P({ id: 'b', name: 'Brand B', price: '8,90', size: '1', unit: 'l' })] };
  const s = C.summarize(st, C.compare(st.products));
  assert.equal(s.text, 'Olive oil: Brand A wins, 7,98 €/l');
  assert.match(s.detail, /Brand B 8,90.€\/l · 10%/);
  const st2 = { title: '', products: st.products };
  assert.equal(C.summarize(st2, C.compare(st2.products)).title, 'Brand A vs Brand B');
});

/* UX fixes: validation wording, ranges, extreme-ratio warning, capped percentages, thousands separator */
const sp = (s) => s.replace(/\s/g, ' ');
t('negative and zero values say "must be above 0"', () => {
  for (const v of ['-5', '−5', '0', '0,00']) {
    const e = C.evaluate(P({ price: v, size: '100', unit: 'g' }));
    assert.equal(e.status, 'invalid');
    assert.deepEqual(e.problems.map(x => x.msg), ['Price must be above 0.'], v);
  }
  assert.equal(C.evaluate(P({ price: '1', size: '-2' })).problems[0].msg, 'Quantity must be above 0.');
  assert.equal(C.evaluate(P({ price: 'abc', size: '1' })).problems[0].msg, 'Price isn’t a number.');
  assert.equal(C.evaluate(P({ price: '1', size: '1', packOn: true, pack: '-3' })).problems[0].msg, 'Pack count must be above 0.');
});
t('all errors are reported at once, one per field', () => {
  const e = C.evaluate(P({ price: '-1', size: 'x', packOn: true, pack: '1,5' }));
  assert.deepEqual(e.problems.map(x => x.field), ['price', 'size', 'pack']);
  assert.equal(e.problems[2].msg, 'Pack count must be a whole number.');
});
t('out-of-range values are rejected, not clamped', () => {
  assert.match(C.evaluate(P({ price: '999999', size: '1' })).problems[0].msg, /Price must be .* or less/);
  assert.match(C.evaluate(P({ price: '1', size: '99999999' })).problems[0].msg, /Quantity must be .* or less/);
  assert.match(C.evaluate(P({ price: '1', size: '1', packOn: true, pack: '5000' })).problems[0].msg, /Pack count must be/);
  assert.equal(C.evaluate(P({ price: '100000', size: '1' })).status, 'ok');
});
t('extreme unit price is flagged on the product', () => {
  const e = C.evaluate(P({ price: '4,19', size: '1', unit: 'g' }));
  assert.equal(e.extreme, 'high');
  assert.equal(sp(C.fmtUnitPrice(e.unitPrice, 'mass')), '4 190,00 €/kg');
  assert.equal(C.evaluate(P({ price: '4,19', size: '1', unit: 'kg' })).extreme, undefined);
  assert.equal(C.evaluate(P({ price: '0,10', size: '100', unit: 'kg' })).extreme, 'low');
  assert.equal(C.evaluate(P({ price: '4000', size: '1', unit: 'un' })).extreme, undefined);
});
t('extreme ratio between products raises a warning', () => {
  const r = C.compare([P({ id: 'a', price: '4,19', size: '1', unit: 'g' }), P({ id: 'b', price: '3', size: '1', unit: 'kg' })]);
  assert.ok(r.ratioWarn && r.ratioWarn.ratio > 1000);
  assert.equal(r.ratioWarn.highId, 'a');
  assert.equal(r.ratioWarn.lowId, 'b');
  const ok = C.compare([P({ id: 'a', price: '4', size: '1', unit: 'kg' }), P({ id: 'b', price: '5', size: '1', unit: 'kg' })]);
  assert.equal(ok.ratioWarn, null);
  const tie = C.compare([P({ id: 'a', price: '4', size: '1', unit: 'kg' }), P({ id: 'b', price: '4', size: '1', unit: 'kg' })]);
  assert.equal(tie.ratioWarn, null);
});
t('% cheaper is capped, % more is capped', () => {
  assert.equal(C.fmtCheaper(99.97), 'over 99%');
  assert.equal(C.fmtCheaper(99.4), '99%');
  assert.equal(C.fmtCheaper(12.4), '12%');
  assert.equal(sp(C.fmtMore(139566)), 'over 999%');
  assert.equal(C.fmtMore(999), '999%');
  assert.equal(C.fmtMore(25), '25%');
  const r = C.compare([P({ id: 'a', price: '4,19', size: '1', unit: 'g' }), P({ id: 'b', price: '3', size: '1', unit: 'kg' })]);
  assert.equal(C.fmtCheaper(r.ranked[1].cheaperPct), 'over 99%');
  const st = { title: '', products: [P({ id: 'a', price: '4,19', size: '1', unit: 'g' }), P({ id: 'b', price: '3', size: '1', unit: 'kg' })] };
  assert.match(C.summarize(st, C.compare(st.products)).detail, /over 99% cheaper/);
});
t('thousands separator in unit prices and numbers', () => {
  assert.equal(sp(C.fmtPrice(4190)), '4 190,00 €');
  assert.equal(sp(C.fmtNum(1234567.5)), '1 234 567,5');
  assert.equal(sp(C.fmtMoney(1000)), '1 000,00 €');
});
t('tiny amounts never show as 0,00', () => {
  assert.equal(sp(C.fmtMoney(0.003)), '< 0,01 €');
  assert.equal(sp(C.fmtMoney(0)), '0,00 €');
  assert.equal(sp(C.fmtMoney(0.02)), '0,02 €');
});
t('saved comparisons without a custom name still summarise', () => {
  const h = C.normalizeHistory([{ id: 'x', at: 1, title: 'A vs B', verdict: 'A wins', text: 'A vs B: A wins', state: null }]);
  assert.equal(h[0].title, 'A vs B');
});

console.log(`${passed} tests passed${process.exitCode ? ', some FAILED' : ''}`);
