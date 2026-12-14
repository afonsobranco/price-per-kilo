/* Price per Kilo: UI and storage. All maths lives in core.js. */
import * as C from './core.js';

const STATE_KEY = 'price-per-kilo-state';
const HISTORY_KEY = 'price-per-kilo-history';
const THEME_KEY = 'price-per-kilo-theme';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (id) => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;

/* ---------- Storage (prefixed keys, never throws) ---------- */
let storageOk = true;
function lsGet(k) { try { return localStorage.getItem(k); } catch { storageOk = false; return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch { storageOk = false; showStorageBanner(); return false; } }
function lsJSON(k) { try { return JSON.parse(lsGet(k) || 'null'); } catch { return null; } }
function showStorageBanner() { const b = $('#storage-banner'); if (b) b.hidden = storageOk; }

let state = C.normalizeState(lsJSON(STATE_KEY));
let history = C.normalizeHistory(lsJSON(HISTORY_KEY));
let lastResult = null;
const saveState = () => lsSet(STATE_KEY, JSON.stringify(state));
const saveHistory = () => lsSet(HISTORY_KEY, JSON.stringify(history));

const productById = (id) => state.products.find(p => p.id === id);
const indexOf = (id) => state.products.findIndex(p => p.id === id);
const nameOf = (id) => { const i = indexOf(id); return C.displayName(state.products[i], i); };

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const smooth = () => (reduceMotion.matches ? 'auto' : 'smooth');

/* ---------- Product cards ---------- */

const UNIT_OPTIONS = Object.entries(C.UNITS).map(([k, u]) => `<option value="${k}">${u.label}</option>`).join('');
const DEAL_OPTIONS = Object.entries(C.DEALS).map(([k, d]) => `<option value="${k}">${esc(d.label)}${d.pt ? ' · ' + esc(d.pt) : ''}</option>`).join('');

function numInput(field, value, label, { suffix = '', cls = '', mode = 'decimal', placeholder = '' } = {}) {
  return `<span class="ctl ${cls}"><input type="text" inputmode="${mode}" autocomplete="off" enterkeyhint="next" data-field="${field}"
    value="${esc(value)}" aria-label="${esc(label)}" placeholder="${esc(placeholder)}" spellcheck="false">${suffix ? `<span class="suffix" aria-hidden="true">${suffix}</span>` : ''}</span>`;
}

function dealFieldsHTML(p, i) {
  const d = p.deal, L = C.letter(i), pt = C.DEALS[d.type].pt;
  const ptLine = pt ? `<span class="pt">On the label: “${esc(pt)}”</span>` : '';
  switch (d.type) {
    case 'pct': return `${numInput('deal.a', d.a, `Product ${L} discount in percent`, { suffix: '%', placeholder: '25' })}<span>off the price</span>${ptLine}`;
    case 'eur': return `${numInput('deal.a', d.a, `Product ${L} discount in euros`, { suffix: '€', cls: 'wide', placeholder: '0,50' })}<span>off the price</span>${ptLine}`;
    case 'xy': return `<span>Buy</span>${numInput('deal.a', d.a, `Product ${L}: buy how many`, { mode: 'numeric', placeholder: '3' })}<span>pay</span>${numInput('deal.b', d.b, `Product ${L}: pay for how many`, { mode: 'numeric', placeholder: '2' })}${ptLine}`;
    case 'second': return `<span>2nd unit</span>${numInput('deal.a', d.a, `Product ${L}: discount on the 2nd unit in percent`, { suffix: '%', placeholder: '50' })}<span>off</span>${ptLine}`;
    case 'nfor': return `${numInput('deal.a', d.a, `Product ${L}: how many in the deal`, { mode: 'numeric', placeholder: '3' })}<span>for</span>${numInput('deal.b', d.b, `Product ${L}: deal total in euros`, { suffix: '€', cls: 'wide', placeholder: '5,00' })}${ptLine}`;
    case 'card': return `${numInput('deal.a', d.a, `Product ${L}: percent credited to the loyalty card`, { suffix: '%', placeholder: '10' })}<span>back on the card</span>
      <label class="check"><input type="checkbox" data-field="deal.counts" ${d.counts ? 'checked' : ''}>Count it as a discount</label>${ptLine}`;
    default: return '';
  }
}

function cardHTML(p, i) {
  const L = C.letter(i), uid = p.id;
  const canRemove = state.products.length > C.MIN_PRODUCTS;
  return `<article class="card pcard" data-id="${uid}" aria-labelledby="nm-${uid}">
    <div class="pc-head">
      <span class="pc-letter" aria-hidden="true">${L}</span>
      <input class="pc-name" id="nm-${uid}" type="text" data-field="name" value="${esc(p.name)}" placeholder="Product ${L}" aria-label="Product ${L} name (optional)" autocomplete="off" enterkeyhint="next" maxlength="60">
      ${canRemove ? `<button type="button" class="icon-btn plain sm" data-remove aria-label="Remove product ${L}" title="Remove">${icon('x')}</button>` : ''}
    </div>
    <div class="pc-grid">
      <div class="field">
        <label for="pr-${uid}">Price</label>
        <span class="ctl" data-ctl="price"><input id="pr-${uid}" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" spellcheck="false" data-field="price" value="${esc(p.price)}" placeholder="0,00" aria-label="Product ${L} price in euros" aria-invalid="false" aria-describedby="er-price-${uid}"><span class="suffix" aria-hidden="true">€</span></span>
      </div>
      <div class="field">
        <span class="lbl"><label for="sz-${uid}" data-size-label>${p.packOn ? 'Each item' : 'Quantity'}</label>
          <button type="button" class="link-btn" data-pack aria-pressed="${p.packOn}" aria-label="Pack of several items" title="Pack of several items (e.g. 6 × 33 cl)">${icon('pack')}Pack</button></span>
        <span class="ctl" data-ctl="size"><input id="sz-${uid}" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" spellcheck="false" data-field="size" value="${esc(p.size)}" placeholder="500" aria-label="Product ${L} ${p.packOn ? 'size of each item' : 'quantity'}" aria-invalid="false" aria-describedby="er-size-${uid}"><select data-field="unit" aria-label="Product ${L} unit">${UNIT_OPTIONS}</select></span>
      </div>
    </div>
    <div class="ferrs"><p class="ferr" id="er-price-${uid}" data-err="price"></p><p class="ferr" id="er-size-${uid}" data-err="size"></p></div>
    <div class="pack-row" data-pack-row ${p.packOn ? '' : 'hidden'}>
      <label for="pk-${uid}">Items in the pack</label>
      <span class="ctl mini" data-ctl="pack"><input id="pk-${uid}" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="next" data-field="pack" value="${esc(p.pack)}" placeholder="6" aria-label="Product ${L} items in the pack" aria-invalid="false" aria-describedby="er-pack-${uid}"></span>
      <span class="eq" data-pack-sum></span>
      <p class="ferr" id="er-pack-${uid}" data-err="pack"></p>
    </div>
    <div class="pc-deal">
      <div class="deal-select-wrap">
        <label for="dl-${uid}">Deal</label>
        <select class="deal-select${p.deal.type !== 'none' ? ' on' : ''}" id="dl-${uid}" data-field="deal.type">${DEAL_OPTIONS}</select>
      </div>
      <div class="deal-fields" data-deal-fields>${dealFieldsHTML(p, i)}</div>
    </div>
    <div class="pc-out" data-out></div>
  </article>`;
}

function renderProducts(focusSel) {
  const box = $('#products');
  box.innerHTML = state.products.map(cardHTML).join('');
  state.products.forEach(p => {
    const card = box.querySelector(`[data-id="${p.id}"]`);
    card.querySelector('[data-field="unit"]').value = p.unit;
    card.querySelector('[data-field="deal.type"]').value = p.deal.type;
  });
  const n = state.products.length;
  $('#add-btn').hidden = n >= C.MAX_PRODUCTS;
  $('#add-count').textContent = `(${n} of ${C.MAX_PRODUCTS})`;
  update();
  if (focusSel) { const el = $(focusSel); if (el) el.focus(); }
}

/* ---------- Live results ---------- */

function kindWord(kind) { return { mass: 'weight (g, kg)', volume: 'volume (ml, cl, l)', count: 'units' }[kind]; }

function cardOutput(e, p, i, res) {
  if (e.status === 'empty') return `<p class="msg">Enter the price and quantity.</p>`;
  if (e.status === 'invalid') return `<p class="msg bad">${icon('alert')}Fix the highlighted value to see the price.</p>`;
  if (e.status === 'incomplete') return `<p class="msg">Add the ${e.missing.join(' and ')}.</p>`;
  const lines = [];
  let pill = '';
  if (e.status === 'deal') return `<p class="msg warn">${icon('alert')}${esc(e.dealError)}</p>`;
  const row = res.ranked.find(r => r.id === e.id);
  const excluded = res.excluded.includes(e.id) || res.status === 'mixed';
  if (res.status === 'ok' || res.status === 'partial') {
    if (excluded) pill = `<span class="pill na">Not comparable</span>`;
    else if (row && row.tied && res.winnerIds.length > 1) pill = `<span class="pill tie">${icon('equal')}Joint cheapest</span>`;
    else if (row && row.tied) pill = `<span class="pill win">${icon('trophy')}Cheapest</span>`;
    else if (row) pill = `<span class="pill more">${icon('up')}${C.fmtMore(row.morePct)} more</span>`;
  } else if (res.status === 'mixed') pill = `<span class="pill na">Not comparable</span>`;

  const d = e.deal;
  if (e.dealError) {
    lines.push(`<span class="warn-text">${icon('alert')}Deal not counted yet: ${esc(e.dealError)}</span>`);
  } else if (e.multibuy) {
    const what = e.dealType === 'nfor' ? `${C.fmtNum(d.minBuy)} for ${C.fmtMoney(d.paid)}` : `${C.fmtNum(d.minBuy)} for ${C.fmtMoney(d.paid)} (${C.fmtMoney(e.perItem)} each)`;
    lines.push(`Buy <strong>${C.fmtNum(d.minBuy)}</strong> to get this price: ${what}`);
    if (Number.isFinite(e.regularUnit)) lines.push(`Just 1: ${C.fmtUnitPrice(e.regularUnit, e.kind)}`);
  } else if (e.dealType === 'pct' || e.dealType === 'eur') {
    lines.push(`You pay ${C.fmtMoney(e.perItem)} instead of ${C.fmtMoney(e.price)} · was ${C.fmtUnitPrice(e.regularUnit, e.kind)}`);
  } else if (e.dealType === 'card') {
    lines.push(`${C.fmtMoney(d.credit)} back on the card${d.creditCounted ? ', counted as a discount' : ', not counted'}${d.creditCounted ? ` · shelf ${C.fmtUnitPrice(e.regularUnit, e.kind)}` : ''}`);
  }
  if (e.extreme) lines.push(`<span class="warn-text">${icon('alert')}${e.extreme === 'high' ? `Over ${C.fmtNum(C.SANITY.maxUnit)} €/${C.KINDS[e.kind].noun}.` : `Under ${C.fmtNum(C.SANITY.minUnit)} €/${C.KINDS[e.kind].noun}.`} Check the quantity and unit.</span>`);
  if (p.packOn) lines.push(`${C.fmtNum(e.pack)} × ${C.fmtNum(e.size)} ${C.UNITS[e.unit].label} = ${C.fmtQty(e.qty, e.kind)}`);
  return `<div class="row"><div class="uprice">${fmtUP(e.unitPrice, e.kind)}</div>${pill}</div>${lines.length ? `<ul class="lines">${lines.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}`;
}
function fmtUP(v, kind) {
  if (!Number.isFinite(v)) return '–';
  return `${C.fmtPrice(v).replace(' €', '')}<small> €/${C.KINDS[kind].noun}</small>`;
}

function invalidNotice(res) {
  const bad = res.evals.map((e, i) => e.status === 'invalid' ? nameOf(e.id) : null).filter(Boolean);
  if (!bad.length) return '';
  return `<div class="notice warn">${icon('alert')}<span>${esc(bad.join(', '))} ${bad.length > 1 ? 'have' : 'has'} a value to fix and ${bad.length > 1 ? 'aren’t' : 'isn’t'} included.</span></div>`;
}
function ratioNotice(res) {
  const w = res.ratioWarn;
  if (!w) return '';
  const n = w.ratio > 9999 ? 'over ' + C.fmtNum(9999) : C.fmtNum(Math.round(w.ratio));
  return `<div class="notice warn" role="alert">${icon('alert')}<span><strong>Check the quantities.</strong> ${esc(nameOf(w.highId))} costs ${n}× more per ${C.KINDS[res.kind].noun} than ${esc(nameOf(w.lowId))}. A wrong unit (g instead of kg, ml instead of l) is the usual cause.</span></div>`;
}

function resultsHTML(res) {
  const inv = invalidNotice(res);
  if (res.status === 'waiting') {
    const need = 2 - res.ok;
    return `<div class="empty-state">${icon('scale')}<span>${need === 2 ? 'Enter the price and quantity of two products to compare them.' : 'One more product with a price and quantity and you’ll see which is cheaper.'}</span></div>${inv}`;
  }
  if (res.status === 'mixed') {
    const kinds = res.kinds.map(k => C.KINDS[k].per).join(' with ');
    return `<div class="notice warn" role="alert">${icon('alert')}<span><strong>Can’t compare ${kinds}.</strong> Use units of the same kind for every product: weight (g, kg), volume (ml, cl, l) or units.</span></div>`;
  }
  const W = res.winnerIds.map(nameOf);
  const best = res.ranked[0];
  const per = C.fmtUnitPrice(best.unitPrice, res.kind);
  let html = '<div class="verdict">';
  if (res.allTied) {
    html += `<p class="big">Same price: <span class="acc">${esc(per)}</span></p><p class="sub">${esc(W.join(' and '))} cost exactly the same per ${C.KINDS[res.kind].noun}.</p>`;
  } else {
    const head = W.length > 1 ? `${esc(W.join(' and '))} tie as cheapest` : `<span class="acc">${esc(W[0])}</span> is cheapest`;
    const second = res.ranked.find(r => !r.tied);
    html += `<p class="big">${head}</p><p class="sub">${esc(per)} · <strong>${C.fmtCheaper(second.cheaperPct)} cheaper</strong> than ${esc(nameOf(second.id))}</p>`;
  }
  html += '</div>' + ratioNotice(res) + inv;

  const wEval = res.evals.find(e => e.id === res.winnerId);
  if (wEval && wEval.multibuy) {
    const d = wEval.deal;
    html += `<div class="notice info">${icon('info')}<span>You need to buy <strong>${C.fmtNum(d.minBuy)}</strong> of ${esc(nameOf(wEval.id))} to get ${esc(per)} (${C.fmtNum(d.minBuy)} for ${C.fmtMoney(d.paid)}).${Number.isFinite(wEval.regularUnit) ? ` Just one costs ${C.fmtUnitPrice(wEval.regularUnit, res.kind)}.` : ''}</span></div>`;
  }

  const losers = res.ranked.filter(r => !r.tied);
  if (losers.length) {
    const wName = esc(W[0]);
    html += '<ul class="cmp-list">' + losers.map(r => {
      const n = esc(nameOf(r.id));
      const p = productById(r.id);
      const be = r.breakEven;
      let beText = '';
      if (be) {
        beText = be.bundle
          ? `${n} would need to be <strong>${C.fmtNum(be.bundle)} for ${C.fmtMoney(be.value)}</strong> to match ${wName}.`
          : `${n} would need to cost <strong>${C.fmtMoney(be.value)}</strong>${p.deal.type !== 'none' && !res.evals.find(x => x.id === r.id).dealError && !(p.deal.type === 'card' && !p.deal.counts) ? ' (shelf price, same deal)' : ''} to match ${wName}${Number.isFinite(C.parseNum(p.price)) ? `, now ${C.fmtMoney(C.parseNum(p.price))}` : ''}.`;
      }
      return `<li class="cmp">
        <div class="cmp-top"><span class="nm">${n}</span><span class="up">${C.fmtUnitPrice(r.unitPrice, res.kind)} · ${C.fmtMore(r.morePct)} more</span></div>
        <p>For the same ${C.fmtQty(r.sameQty, res.kind)}: ${wName} ${C.fmtMoney(r.winnerCostSameQty)}, ${n} ${C.fmtMoney(r.thisCostSameQty)}. <span class="save">You save ${C.fmtMoney(r.saved)}</span>${Math.abs(r.sameQty - 1) > 1e-9 ? ` (${C.fmtMoney(r.diffPerBase)} per ${C.KINDS[res.kind].noun})` : ''}.</p>
        ${beText ? `<p>${beText}</p>` : ''}
      </li>`;
    }).join('') + '</ul>';
  }
  if (res.excluded.length) {
    const names = res.excluded.map(id => esc(nameOf(id))).join(', ');
    html += `<div class="notice warn">${icon('alert')}<span>${names} ${res.excluded.length > 1 ? 'are' : 'is'} left out: priced per ${esc(kindWord(res.evals.find(e => e.id === res.excluded[0]).kind))}, not ${esc(kindWord(res.kind))}.</span></div>`;
  }
  return html;
}

function update() {
  const res = C.compare(state.products);
  lastResult = res;
  state.products.forEach((p, i) => {
    const card = $(`#products [data-id="${p.id}"]`);
    if (!card) return;
    const e = res.evals[i];
    card.querySelector('[data-out]').innerHTML = cardOutput(e, p, i, res);
    card.classList.toggle('is-winner', (res.status === 'ok' || res.status === 'partial') && res.winnerIds.includes(p.id) && !res.allTied);
    const probs = new Map((e.problems || []).map(x => [x.field, x.msg]));
    ['price', 'size', 'pack'].forEach(f => {
      card.querySelector(`[data-ctl="${f}"]`)?.classList.toggle('bad', probs.has(f));
      const er = card.querySelector(`[data-err="${f}"]`);
      if (er) er.textContent = probs.get(f) || '';
    });
    card.querySelectorAll('input[data-field="price"],input[data-field="size"],input[data-field="pack"]').forEach(inp => inp.setAttribute('aria-invalid', String(probs.has(inp.dataset.field))));
    const sum = card.querySelector('[data-pack-sum]');
    if (sum) sum.textContent = p.packOn && Number.isFinite(e.qty) ? `= ${C.fmtQty(e.qty, e.kind).replace(/ /g, ' ')} in total` : '';
  });
  $('#res-body').innerHTML = resultsHTML(res);
  $('#save-btn').disabled = !(res.ranked && res.ranked.length >= 2);
  updateBar(res);
}

/* ---------- Sticky result bar (stacked layout: the verdict is below the products) ---------- */
let resultsVisible = false;
function updateBar(res) {
  const bar = $('#rbar');
  let has = false;
  if (res.ranked && res.ranked.length >= 2 && (res.status === 'ok' || res.status === 'partial')) {
    has = true;
    const per = C.fmtUnitPrice(res.ranked[0].unitPrice, res.kind);
    if (res.allTied) { $('#rb-t').textContent = 'Same price'; $('#rb-s').textContent = per; }
    else {
      const W = res.winnerIds.map(nameOf);
      const second = res.ranked.find(r => !r.tied);
      $('#rb-t').textContent = W.length > 1 ? `${W.join(' and ')} tie as cheapest` : `${W[0]} is cheapest`;
      $('#rb-s').textContent = `${per} · ${C.fmtCheaper(second.cheaperPct)} cheaper`;
    }
  }
  document.body.classList.toggle('rbar-on', has);
  bar.dataset.has = has ? '1' : '';
  syncBar();
}
function syncBar() {
  const bar = $('#rbar');
  const show = bar.dataset.has === '1' && !resultsVisible;
  bar.hidden = !show;
  document.documentElement.style.setProperty('--rbar-h', show && getComputedStyle(bar).display !== 'none' ? '66px' : '0px');
}
if ('IntersectionObserver' in window) {
  new IntersectionObserver((en) => { resultsVisible = en[0].isIntersecting; syncBar(); }, { threshold: 0.2 }).observe($('#results'));
}
$('#rbar').addEventListener('click', () => $('#results').scrollIntoView({ block: 'start', behavior: smooth() }));
addEventListener('resize', syncBar);
document.addEventListener('focusin', (ev) => { if (ev.target.matches?.('input, select, textarea')) document.body.classList.add('typing'); });
document.addEventListener('focusout', () => document.body.classList.remove('typing'));

/* ---------- Events ---------- */

function setField(p, field, el) {
  if (field === 'deal.counts') p.deal.counts = el.checked;
  else if (field.startsWith('deal.')) p.deal[field.slice(5)] = el.value;
  else p[field] = el.value;
}

$('#products').addEventListener('input', (ev) => {
  const el = ev.target, field = el.dataset.field;
  const card = el.closest('.pcard');
  if (!field || !card) return;
  const p = productById(card.dataset.id);
  if (!p) return;
  if (field === 'deal.type') return; // handled on change
  setField(p, field, el);
  saveState();
  update();
});

$('#products').addEventListener('change', (ev) => {
  const el = ev.target, field = el.dataset.field;
  const card = el.closest('.pcard');
  if (!card) return;
  const p = productById(card.dataset.id);
  if (!p) return;
  if (field === 'deal.type') {
    p.deal = { type: el.value, a: '', b: '', counts: p.deal.counts !== false };
    el.classList.toggle('on', el.value !== 'none');
    card.querySelector('[data-deal-fields]').innerHTML = dealFieldsHTML(p, indexOf(p.id));
    saveState();
    update();
    card.querySelector('[data-deal-fields] input')?.focus();
    return;
  }
  if (field === 'unit' || field === 'deal.counts') {
    setField(p, field, el);
    saveState();
    update();
  }
});

$('#products').addEventListener('click', (ev) => {
  const card = ev.target.closest('.pcard');
  if (!card) return;
  const p = productById(card.dataset.id);
  if (ev.target.closest('[data-remove]')) {
    const before = snapshot();
    const i = indexOf(p.id);
    state.products.splice(i, 1);
    saveState();
    renderProducts();
    toast(`Removed ${C.displayName(p, i)}.`, () => restore(before));
    return;
  }
  const packBtn = ev.target.closest('[data-pack]');
  if (packBtn) {
    p.packOn = !p.packOn;
    packBtn.setAttribute('aria-pressed', String(p.packOn));
    card.querySelector('[data-pack-row]').hidden = !p.packOn;
    card.querySelector('[data-size-label]').textContent = p.packOn ? 'Each item' : 'Quantity';
    card.querySelector('[data-field="size"]').setAttribute('aria-label', `Product ${C.letter(indexOf(p.id))} ${p.packOn ? 'size of each item' : 'quantity'}`);
    saveState();
    update();
    if (p.packOn) card.querySelector('[data-field="pack"]').focus();
  }
});

/* Enter moves to the next field, like a "Next" key. */
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter' || ev.isComposing) return;
  const el = ev.target;
  if (!(el instanceof HTMLInputElement) || el.type === 'checkbox') return;
  if (!el.closest('#products') && el.id !== 'title') return;
  ev.preventDefault();
  const fields = $$('#title, #products input[type="text"]').filter(x => x.offsetParent !== null);
  const next = fields[fields.indexOf(el) + 1];
  if (next) next.focus(); else el.blur();
});

$('#title').value = state.title;
$('#title').addEventListener('input', (ev) => { state.title = ev.target.value; saveState(); });

$('#add-btn').addEventListener('click', () => {
  if (state.products.length >= C.MAX_PRODUCTS) return;
  const last = state.products[state.products.length - 1];
  const p = C.blankProduct(last ? last.unit : 'g');
  state.products.push(p);
  saveState();
  renderProducts(`#pr-${p.id}`);
  $(`[data-id="${p.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: smooth() });
});

function snapshot() { return JSON.stringify(state); }
function restore(json) {
  state = C.normalizeState(JSON.parse(json));
  $('#title').value = state.title;
  saveState();
  renderProducts();
}

$('#new-btn').addEventListener('click', () => {
  const before = snapshot();
  const unit = state.products[0]?.unit || 'g';
  state = C.normalizeState({ products: [C.blankProduct(unit), C.blankProduct(unit)] });
  $('#title').value = '';
  saveState();
  renderProducts();
  window.scrollTo({ top: 0, behavior: smooth() });
  const first = $('#products input[data-field="price"]');
  if (first) first.focus({ preventScroll: true });
  const hadData = JSON.parse(before).products.some(p => p.price || p.size) || JSON.parse(before).title;
  if (hadData) toast('Started a new comparison.', () => restore(before));
});

/* ---------- History ---------- */

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

function renderHistory() {
  const list = $('#hist');
  list.innerHTML = history.map(h => {
    const d = new Date(h.at);
    const [title] = [h.title];
    return `<li data-hid="${esc(h.id)}">
      <div class="body">
        <div class="t">${esc(title)}: <span class="w">${esc(h.verdict)}</span></div>
        ${h.detail ? `<div class="d">${esc(h.detail)}</div>` : ''}
        <div class="when"><time datetime="${d.toISOString()}">${dateFmt.format(d)}, ${timeFmt.format(d)}</time></div>
      </div>
      <div class="acts">
        ${h.state ? `<button type="button" class="icon-btn plain sm" data-hopen aria-label="Open ${esc(title)} again" title="Open again">${icon('open')}</button>` : ''}
        <button type="button" class="icon-btn plain sm" data-hdel aria-label="Delete ${esc(title)}" title="Delete">${icon('trash')}</button>
      </div>
    </li>`;
  }).join('');
  $('#hist-empty').hidden = history.length > 0;
  $('#hist-count').textContent = history.length ? String(history.length) : '';
}

const saveDlg = $('#save-dlg');
$('#save-btn').addEventListener('click', () => {
  const res = C.compare(state.products);
  const s = C.summarize(state, res);
  if (!s) return;
  hideToast();
  $('#save-name').value = s.title;
  if (typeof saveDlg.showModal === 'function') saveDlg.showModal(); else commitSave(s.title);
  $('#save-name').focus();
  $('#save-name').select();
});
function commitSave(name) {
  const res = C.compare(state.products);
  const s = C.summarize(state, res);
  if (!s) return;
  const title = (name || '').trim().slice(0, 80) || s.title;
  history.unshift({ id: Math.random().toString(36).slice(2, 9), at: Date.now(), title, verdict: s.verdict, detail: s.detail, text: `${title}: ${s.verdict}`, state: JSON.parse(snapshot()) });
  history = history.slice(0, C.HISTORY_MAX);
  saveHistory();
  renderHistory();
  toast('Result saved.');
}
$('#save-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const name = $('#save-name').value;
  saveDlg.close();
  commitSave(name);
});
$('#save-cancel').addEventListener('click', () => saveDlg.close());
saveDlg.addEventListener('click', (ev) => { if (ev.target === saveDlg) saveDlg.close(); }); // backdrop

$('#hist').addEventListener('click', (ev) => {
  const li = ev.target.closest('li[data-hid]');
  if (!li) return;
  const i = history.findIndex(h => h.id === li.dataset.hid);
  if (i < 0) return;
  if (ev.target.closest('[data-hdel]')) {
    const removed = history[i];
    history.splice(i, 1);
    saveHistory();
    renderHistory();
    toast('Deleted saved result.', () => { history.splice(Math.min(i, history.length), 0, removed); saveHistory(); renderHistory(); });
  } else if (ev.target.closest('[data-hopen]')) {
    const before = snapshot();
    restore(JSON.stringify(history[i].state));
    window.scrollTo({ top: 0, behavior: smooth() });
    toast(`Opened “${history[i].title}”.`, () => restore(before));
  }
});

/* ---------- Toast ---------- */
let toastTimer, toastUndo;
function hideToast() { clearTimeout(toastTimer); toastUndo = null; $('#toast').hidden = true; document.documentElement.style.removeProperty('--toast'); }
function toast(text, undo) {
  $('#toast-text').textContent = text;
  const btn = $('#toast-btn');
  toastUndo = undo || null;
  btn.hidden = !undo;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, undo ? 5000 : 4000);
}
$('#toast-btn').addEventListener('click', () => { const u = toastUndo; hideToast(); if (u) u(); });

/* ---------- Theme ---------- */
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
function themeChoice() { const t = lsGet(THEME_KEY); return t === 'light' || t === 'dark' ? t : 'system'; }
function effectiveTheme() { const c = themeChoice(); return c === 'system' ? (darkMQ.matches ? 'dark' : 'light') : c; }
function applyTheme() {
  const c = themeChoice();
  if (c === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = c;
  const dark = effectiveTheme() === 'dark';
  const btn = $('#theme-btn');
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.innerHTML = icon(dark ? 'sun' : 'moon');
  $$('meta[name="theme-color"]').forEach(m => {
    if (c === 'system') m.content = m.media.includes('dark') ? '#14110e' : '#f7f4f0';
    else m.content = dark ? '#14110e' : '#f7f4f0';
  });
}
$('#theme-btn').addEventListener('click', () => {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  // Back to "system" when the choice matches the system again.
  if ((next === 'dark') === darkMQ.matches) { try { localStorage.removeItem(THEME_KEY); } catch { /* ignore */ } }
  else lsSet(THEME_KEY, next);
  applyTheme();
});
darkMQ.addEventListener?.('change', applyTheme);

/* ---------- Start ---------- */
applyTheme();
renderProducts();
renderHistory();
lsSet(STATE_KEY, JSON.stringify(state));
showStorageBanner();

// Ask the browser to keep this app's saved data (only when installed, to avoid a prompt on first visit).
(async () => {
  try {
    const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (installed && navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch (_) {}
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
