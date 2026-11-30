import { store, loadLocal, saveSettings, addTx, updateTx, deleteTx, uid, initFirebase, reimportHistory } from './store.js?v=149';
import { TRANSFERS } from './defaults.js?v=149';
import { round, ymd, parseYmd, addDays, weekStart, monthStats, weekStats, weekPaidState, standardWeek, weeklyGoal, planTxsFor, afterReset, splitPct, paydaysInMonth, billsTotal, firstTotal, billAmount, categoryAvg, categoryBudget, cardBalance, cardDetail, cycleWindow, rollCardBaseline, billsProjection, cardPlan, paymentSchedule, nextPayday, weekPlan, monthlyIncome, trends, loanStats, investFV, addMonthsYmd, txNet } from './calc.js?v=149';

const $ = (s) => document.querySelector(s);
// Condense the title bar once the page has moved. Kept on <body> so a
// re-render of the header never loses it, and read inside rAF so a scroll
// never does layout work on the event itself.
// A position:fixed overlay is laid out against the LAYOUT viewport, so the
// moment you pinch-zoom it sits somewhere you cannot pan to and the sheet is
// stuck off-screen. Track the visual viewport instead and the sheet always
// covers exactly what you can see. At scale 1 these are the layout viewport to
// the pixel, so nothing changes until you zoom — or until the on-screen
// keyboard shrinks the view, which had the same effect.
const vvp = window.visualViewport;
function trackViewport() {
  const r = document.documentElement.style;
  r.setProperty('--vv-x', vvp.offsetLeft + 'px');
  r.setProperty('--vv-y', vvp.offsetTop + 'px');
  r.setProperty('--vv-w', vvp.width + 'px');
  r.setProperty('--vv-h', vvp.height + 'px');
}
if (vvp) {
  trackViewport();
  vvp.addEventListener('resize', trackViewport, { passive: true });
  vvp.addEventListener('scroll', trackViewport, { passive: true });
}

let scrollTick = false;
addEventListener('scroll', () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => { scrollTick = false; document.body.classList.toggle('scrolled', scrollY > 26); });
}, { passive: true });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: Math.abs(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
// A headline figure is set as large as it can be and still fit. CSS cannot
// measure text, so the size steps down by how long the string turned out --
// "-$4,543,271.41" ran straight off the edge of its card at the full size.
const fit = (str) => (String(str).length > 12 ? ' xs' : String(str).length > 9 ? ' sm' : '');
// Text-box number formatting: show thousands separators, parse back by stripping them.
const fmtNum = (n) => (n == null || n === '' || isNaN(n)) ? '' : Number(n).toLocaleString('en-US', { minimumFractionDigits: Math.abs(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const parseNum = (v) => { const n = parseFloat(String(v).replace(/[^0-9.\-]/g, '')); return isNaN(n) ? 0 : n; };

// ---------- icons ----------
// One stroke set, 24×24 on currentColor, so every glyph in the app shares a
// weight and an optical size. Emoji were the loudest thing on the page and the
// one that made it read like a toy next to a bank's own app.
const ICON = {
  cart: '<circle cx="9.6" cy="19.4" r="1.3"/><circle cx="17.4" cy="19.4" r="1.3"/><path d="M2.6 3.6h2.2l2.4 11.1h11.1l1.9-8.2H6.2"/>',
  fuel: '<path d="M4.2 20.6V5.4A1.9 1.9 0 0 1 6.1 3.5h5.2a1.9 1.9 0 0 1 1.9 1.9v15.2"/><path d="M2.8 20.6h11.8"/><path d="M6.4 8.2h4.6"/><path d="M13.2 9.6h2.6a1.6 1.6 0 0 1 1.6 1.6v5.2a1.7 1.7 0 0 0 3.4 0V8.3l-2.7-2.7"/>',
  utensils: '<path d="M6.4 3v7a2.3 2.3 0 0 0 4.6 0V3"/><path d="M8.7 10.4V21"/><path d="M17.4 3c-1.7 1.3-2.6 3.1-2.6 5.4 0 1.8.9 2.9 2.6 3.2V21"/>',
  receipt: '<path d="M5.6 2.9h12.8v18.2l-2.1-1.5-2.1 1.5-2.2-1.5-2.1 1.5-2.1-1.5-2.2 1.5z"/><path d="M8.8 8.2h6.4M8.8 12.2h6.4"/>',
  coins: '<ellipse cx="12" cy="6.2" rx="7" ry="2.9"/><path d="M5 6.2v5.1c0 1.6 3.1 2.9 7 2.9s7-1.3 7-2.9V6.2"/><path d="M5 11.3v5.1c0 1.6 3.1 2.9 7 2.9s7-1.3 7-2.9v-5.1"/>',
  landmark: '<path d="M3.2 9.6 12 4.1l8.8 5.5"/><path d="M5.4 10.2v7.9M9.8 10.2v7.9M14.2 10.2v7.9M18.6 10.2v7.9"/><path d="M2.8 20.6h18.4"/>',
  card: '<rect x="2.6" y="5.2" width="18.8" height="13.6" rx="2.6"/><path d="M2.6 9.8h18.8"/><path d="M6.4 15h3.3"/>',
  moneyIn: '<path d="M12 3.6v11.8"/><path d="M7.5 11 12 15.4 16.5 11"/><path d="M4.4 20.4h15.2"/>',
  swap: '<path d="M4 8.4h13.4"/><path d="M14.2 5.2 17.4 8.4l-3.2 3.2"/><path d="M20 15.6H6.6"/><path d="M9.8 12.4 6.6 15.6l3.2 3.2"/>',
  person: '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 20.4a7.2 7.2 0 0 1 14.4 0"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 6.9V12l3.5 2.1"/>',
  undo: '<path d="M3.6 9.6h10.8a5.4 5.4 0 0 1 0 10.8H8.2"/><path d="M7.3 5.4 3.6 9.6l3.7 4.2"/>',
  trend: '<path d="M3.6 16.5 9 11.1l3.6 3.6 7.8-7.8"/><path d="M15.3 6.9h5.1V12"/>',
  search: '<circle cx="10.6" cy="10.6" r="6.6"/><path d="m15.4 15.4 5.2 5.2"/>',
  sliders: '<path d="M4 7.4h8.2M16.8 7.4H20"/><circle cx="14.5" cy="7.4" r="2.3"/><path d="M4 16.6h3.2M11.8 16.6H20"/><circle cx="9.5" cy="16.6" r="2.3"/>',
  plus: '<path d="M12 5.2v13.6M5.2 12h13.6"/>',
  check: '<path d="m4.9 12.5 4.8 4.8 9.4-10.6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  right: '<path d="m9.6 5.6 6.4 6.4-6.4 6.4"/>',
  left: '<path d="M14.4 5.6 8 12l6.4 6.4"/>',
  down: '<path d="m5.6 9.6 6.4 6.4 6.4-6.4"/>',
  refresh: '<path d="M20.3 11.2a8.4 8.4 0 0 0-14.4-4.8L3.7 8.5"/><path d="M3.7 4.3v4.2h4.2"/><path d="M3.7 12.8a8.4 8.4 0 0 0 14.4 4.8l2.2-2.1"/><path d="M20.3 19.7v-4.2h-4.2"/>',
  pencil: '<path d="M4.2 19.8h4.1L19.6 8.5a2.3 2.3 0 0 0-3.3-3.3L5 16.6z"/><path d="m14.9 6.9 3.2 3.2"/>',
  trash: '<path d="M4.6 6.4h14.8"/><path d="M9.6 6.4V4.8c0-.7.6-1.3 1.3-1.3h2.2c.7 0 1.3.6 1.3 1.3v1.6"/><path d="m6.9 6.4.9 13.4a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4l.9-13.4"/>',
  ban: '<circle cx="12" cy="12" r="8.6"/><path d="M5.9 18.1 18.1 5.9"/>',
  inbox: '<path d="M3.2 13.6h4.4l1.3 2.4h6.2l1.3-2.4h4.4"/><path d="M5.7 4.6h12.6l2.5 9v4.4a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2v-4.4z"/>',
  bolt: '<path d="M13.4 2.6 4.6 13.8h6.2l-.8 7.6 8.9-11.2h-6.3z"/>',
  alert: '<path d="M12 3.8 21.2 19.9H2.8z"/><path d="M12 9.7v4.3M12 17.2h.01"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11.1v5.3M12 7.9h.01"/>',
  lock: '<rect x="4.8" y="10.4" width="14.4" height="10.2" rx="2.4"/><path d="M8.2 10.4V7.7a3.8 3.8 0 0 1 7.6 0v2.7"/>',
  calendar: '<rect x="3.4" y="5.3" width="17.2" height="15.3" rx="2.4"/><path d="M3.4 10.1h17.2M8.4 3.5v3.5M15.6 3.5v3.5"/>',
  split: '<rect x="3.4" y="4.5" width="17.2" height="15" rx="2.4"/><path d="M3.4 12h17.2"/>',
  updown: '<path d="M8 9.2 12 5.2l4 4M8 14.8l4 4 4-4"/>',
  arrowRight: '<path d="M4 12h14.6"/><path d="m14 7.2 4.8 4.8-4.8 4.8"/>',
  house: '<path d="m3.4 10.6 8.6-6.8 8.6 6.8"/><path d="M5.6 9.4v11h12.8v-11"/><path d="M9.8 20.4v-5.6h4.4v5.6"/>',
  car: '<path d="m5.1 11.4 1.6-4.3a2.1 2.1 0 0 1 2-1.4h6.6a2.1 2.1 0 0 1 2 1.4l1.6 4.3"/><rect x="2.8" y="11.4" width="18.4" height="6.1" rx="2"/><circle cx="7.4" cy="17.5" r="1.5"/><circle cx="16.6" cy="17.5" r="1.5"/>',
  truck: '<rect x="2.6" y="6.4" width="10.6" height="10" rx="1.6"/><path d="M13.2 9.8h3.6l3.6 3.6v3h-7.2z"/><circle cx="7" cy="18.4" r="1.8"/><circle cx="17" cy="18.4" r="1.8"/>',
  trailer: '<rect x="2.6" y="6.8" width="14.4" height="8.6" rx="1.8"/><path d="M17 11.1h4.4"/><circle cx="8.2" cy="17.6" r="1.8"/>',
  clipboard: '<rect x="5.2" y="4.6" width="13.6" height="16.2" rx="2.2"/><path d="M9.2 4.6V3.5a1.4 1.4 0 0 1 1.4-1.4h2.8a1.4 1.4 0 0 1 1.4 1.4v1.1z"/><path d="M8.8 10.6h6.4M8.8 14.6h4.2"/>',
  tag: '<path d="M11.5 2.9h8.4a1.2 1.2 0 0 1 1.2 1.2v8.4l-9.2 9.2a1.6 1.6 0 0 1-2.3 0l-7.3-7.3a1.6 1.6 0 0 1 0-2.3z"/><circle cx="16.7" cy="7.3" r="1.3"/>',
  cash: '<rect x="2.4" y="6.2" width="19.2" height="11.6" rx="2.2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.1 12h.01M17.9 12h.01"/>',
  link: '<path d="M10.2 13.8a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 1 0-5.7-5.7l-1.4 1.4"/><path d="M13.8 10.2a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 1 0 5.7 5.7l1.4-1.4"/>',
  backspace: '<path d="M9.3 5.2h9.5a2.4 2.4 0 0 1 2.4 2.4v8.8a2.4 2.4 0 0 1-2.4 2.4H9.3L2.8 12z"/><path d="m11.6 9.6 5 4.8M16.6 9.6l-5 4.8"/>',
  reset: '<path d="M3.9 12a8.1 8.1 0 1 0 2.5-5.8L3.3 9.2"/><path d="M3.1 4.6v4.8h4.8"/>',
};
const icon = (name, cls = '') => ICON[name] ? `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>` : '';

// One shape for every inline message: an icon column and a tinted panel. A
// stack of boxes with differently coloured left edges read as notification
// spam; a bank states the same things in one consistent block.
const NOTICE_ICON = { info: 'info', warn: 'alert', bad: 'alert', good: 'check' };
const notice = (kind, html, attrs = '') =>
  `<div class="notice ${kind}"${attrs}>${icon(NOTICE_ICON[kind] || 'info')}<div class="nt-b">${html}</div></div>`;

// Which symbol stands for a category, a transfer or a loan. A default one has a
// drawn icon; anything you added yourself gets its initial, the way a bank
// labels a payee it has never seen. The emoji stays in the data either way, and
// Settings · Row icons switches back to showing it.
const GLYPH = {
  groceries: 'cart', gas: 'fuel', 'eating-out': 'utensils', personal: 'tag', other: 'receipt',
  income: 'moneyIn', savings: 'coins', bills: 'landmark', card: 'card', transfer: 'swap',
  car: 'car', truck: 'truck', trailer: 'trailer', house: 'house', loan: 'cash',
};
const monogram = (name) => `<span class="mono">${esc(String(name || '?').trim().slice(0, 1).toUpperCase())}</span>`;
function glyph(o, fallback) {
  if (!o) return icon(fallback || 'receipt');
  if (S().iconStyle === 'emoji' && o.emoji) return o.emoji;
  const k = GLYPH[o.id] || GLYPH[o.icon];
  if (k) return icon(k);
  if (fallback && !o.name) return icon(fallback);
  return monogram(o.name);
}

const today = () => ymd(new Date());
const monthKey = (d) => ymd(d).slice(0, 7);
const monthLabel = (k) => parseYmd(k + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const monthShort = (k) => parseYmd(k + '-01').toLocaleDateString('en-US', { month: 'long' });
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10 < 4 ? n % 10 : 0]);
// Tight lists drop the year when it's this one — "Nov 1" instead of "Nov 1, 2026" —
// so a long merchant name keeps the room instead. Other years still say so.
const tightDate = (d) => d.toLocaleDateString('en-US', d.getFullYear() === new Date().getFullYear()
  ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
const NEVER = 'never at this rate';
const moYr = (s) => (s ? parseYmd(s).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : NEVER);

const ACT_PAGE = 120;   // statement rows drawn per page
const ui = { tab: 'home', month: monthKey(new Date()), filter: 'all', all: false, q: '', actLimit: ACT_PAGE, planDraft: {}, planLive: true, openCat: null, openLoan: null, weekOff: 0 };
try { ui.planDraft = JSON.parse(localStorage.getItem('plan-draft') || '{}') || {}; } catch { ui.planDraft = {}; }
// Plans used to be one shared scratchpad; they are now kept per week. Anything
// in the old flat shape belongs to whatever week it was typed in, i.e. this one.
if (Object.values(ui.planDraft).some((v) => typeof v === 'number')) {
  const old = {};
  Object.entries(ui.planDraft).forEach(([k, v]) => { if (typeof v === 'number') old[k] = v; });
  ui.planDraft = { [weekStart(new Date(), 5)]: old };
}
try { ui.planLive = JSON.parse(localStorage.getItem('plan-live') ?? 'true'); } catch { ui.planLive = true; }
// Paycheck row: the spending account's real balance by default, the planned
// figure on request. What's actually in the account is the more useful number.
try { ui.payLive = JSON.parse(localStorage.getItem('pay-live') ?? 'true'); } catch { ui.payLive = true; }
const savePayLive = () => { try { localStorage.setItem('pay-live', JSON.stringify(!!ui.payLive)); } catch {} };

// Which collapsibles are open. render() rebuilds the DOM, so without this a
// section closes itself the moment anything inside it changes a value.
try { ui.open = JSON.parse(localStorage.getItem('open-sections') || '{}') || {}; } catch { ui.open = {}; }
const saveOpen = () => { try { localStorage.setItem('open-sections', JSON.stringify(ui.open || {})); } catch {} };
const isOpen = (key, dflt = false) => (ui.open && ui.open[key] !== undefined ? !!ui.open[key] : dflt);
const openAttr = (key, dflt = false) => `data-dkey="${key}"${isOpen(key, dflt) ? ' open' : ''}`;
document.addEventListener('toggle', (e) => {
  const k = e.target && e.target.dataset && e.target.dataset.dkey;
  if (!k) return;
  (ui.open ||= {})[k] = e.target.open;
  saveOpen();
}, true);
const savePlanDraft = () => { try { localStorage.setItem('plan-draft', JSON.stringify(ui.planDraft || {})); } catch {} };
const savePlanLive = () => { try { localStorage.setItem('plan-live', JSON.stringify(!!ui.planLive)); } catch {} };

// ---------- multi-select + live totaller ----------
// Every purchase row carries a checkbox, always ready — tap any to add them up.
// The running total never persists: leaving the view (closing a sheet or switching
// tabs) clears it.
const sel = { ids: new Set() };
const selTotal = () => round([...sel.ids].reduce((a, id) => { const t = store.txs.find((x) => x.id === id); return a + (t ? t.amount : 0); }, 0));
function renderSelBar() {
  const el = $('#seltotal'); if (!el) return;
  if (sel.ids.size === 0) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = `<div class="selbar">
    <span class="selcount">${sel.ids.size} selected</span><span class="seltot">${money(selTotal())}</span>
    <button class="selclear" data-act="sel-done">Clear</button></div>`;
}
function resetSel() { if (!sel.ids.size) { renderSelBar(); return; } sel.ids.clear(); renderSelBar(); }

// ---------- helpers ----------
const S = () => store.settings;
const cat = (id) => S().categories.find((c) => c.id === id);
const cb = (c) => categoryBudget(S(), store.txs, c);   // effective category budget (avg for gas when on)
const tfer = (id) => TRANSFERS.find((t) => t.id === id);
// Order by when it was entered (newest first), not by the purchase date.
const entryTime = (t) => (t.at != null ? t.at : parseYmd(t.date).getTime());
const sortTx = (a, b) => entryTime(b) - entryTime(a) || (b.id > a.id ? 1 : -1);
const sortByDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : sortTx(a, b));
const monthTxs = () => store.txs.filter((t) => t.date.startsWith(ui.month)).sort(sortTx);
const MS = () => monthStats(S(), store.txs, ui.month);
const barClass = (spent, budget) => (spent > budget ? 'over' : spent > budget * 0.85 ? 'warn' : '');
const pct = (a, b) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);

// ---------- rendering ----------
let pendingPromptShown = false;
function maybePendingPrompt() {
  if (pendingPromptShown || !$('#sheet').hidden) return;
  if (!(S().pending || []).length) return;       // nothing waiting, nothing to interrupt for
  pendingPromptShown = true;
  openPending();
}
function render() {
  if (!bankUI.booted && S().bankOn) { bankUI.booted = true; bankUI.on = true; setTimeout(bankAuto, 0); }
  document.querySelectorAll('#tabs button').forEach((b) => {
    const on = b.dataset.tab === ui.tab;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#app').innerHTML = ({ home, plan: planTab, finance, settings }[ui.tab] || home)();
}
store.onChange = () => { if (!document.activeElement || !document.activeElement.closest('#app input')) render(); };

function header(title, nav = true) {
  const months = !nav ? '' : `<div class="month">
    <button data-act="prev" aria-label="Previous month">‹</button><button data-act="next" aria-label="Next month">›</button></div>`;
  const sub = nav ? monthLabel(ui.month) : '';
  return `<div class="apptop"><div class="ttl"><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${months}</div>`;
}

// Name the days the week covers. It starts on a Friday, so it often begins in
// the month before — which is why the week total can be non-zero while the
// month's own list below is still empty.
const weekSpan = (a) => `${tightDate(a)} – ${tightDate(addDays(a, 6))}`;
function weekRangeLabel(ws) { return weekSpan(parseYmd(ws.start)); }

function home() {
  const s = S(), ms = MS();
  const pend = s.pending || [];
  const ws = weekStats(s, store.txs);
  const bal = cardBalance(s, store.txs);
  const weekly = ms.isCurrent && s.weeklyBudget > 0;

  let hero;
  if (weekly) {
    const cardRet = round((s.returns || []).filter((r) => (r.pay || 'credit') !== 'cash').reduce((a, r) => a + Math.abs(r.amount || 0), 0));
    const stat3 = bal > 0
      ? `<div><b class="${fit(money(bal)).trim()}">${money(bal)}</b><span>${cardRet > 0 ? `Card · ${money(cardRet)} to return` : 'Card balance'}</span></div>`
      : `<div><b class="${fit(money(s.weeklySavings)).trim()}">${money(s.weeklySavings)}</b><span>Weekly savings</span></div>`;
    hero = `<button class="card hero tappable" data-act="week" aria-label="Left to spend this week — open the weekly breakdown">
      <div class="label">Left to spend <span class="hint">${weekRangeLabel(ws)}${icon('right')}</span></div>
      <div class="big${fit(money(ws.left))} ${ws.left < 0 ? 'neg' : ''}">${money(ws.left)}</div>
      <div class="bar ${barClass(ws.spent, ws.budget)}"><i style="width:${pct(ws.spent, ws.budget)}%"></i></div>
      <div class="note" style="margin:8px 0 0">${money(ws.spent)} of ${money(ws.budget)}${
        ws.ids.length ? ' · ' + ws.ids.map((i) => esc(cat(i)?.name)).filter(Boolean).join(', ') : ''}</div>
      <div class="stats">
        <div><b class="${fit(money(ws.spent)).trim()}">${money(ws.spent)}</b><span>Spent this week</span></div>
        ${stat3}
      </div></button>`;
  } else {
    const n = ms.list.filter((t) => t.type === 'expense').length;
    hero = `<div class="card hero">
      <div class="label">Spent in ${monthShort(ui.month)}</div>
      <div class="big${fit(money(ms.spent))}">${money(ms.spent)}</div>
      <div class="note" style="margin:8px 0 0">${n} purchase${n === 1 ? '' : 's'}${ms.income ? ` · ${money(ms.income)} income` : ''}</div></div>`;
  }
  const cardTrim = weekly && ws.trimmedByCard > 0
    ? notice('info', `Weekly ${money(ws.planBudget)} − ${money(ws.trimmedByCard)} freed for the card = <b>${money(ws.baseBudget)}</b> to spend this week.`)
    : '';
  const rollover = weekly && ws.overage > 0 && !ws.reset
    ? notice('warn', `You went ${money(ws.overage)} over last week, so it's come off this week — <b>${money(ws.budget)} to spend</b> instead of ${money(ws.baseBudget)}.<div class="nt-a"><button class="link" data-act="overage-view">Review</button><button class="link" data-act="week-reset">Forgive it</button></div>`)
    : '';
  // Forgiving purchases one by one can take the over-spend to zero, at which
  // point every note about it disappears and the week looks like it was always
  // fine. Say what's being left out instead of going quiet.
  const prevStart = weekStart(addDays(parseYmd(ws.start), -1), s.weekStartDay ?? 5);
  const ignored = store.txs.filter((t) => t.type === 'expense' && t.exBudget
    && ws.ids.includes(t.category) && t.date >= prevStart && t.date < ws.start);
  const ignoredSum = round(ignored.reduce((a, t) => a + t.amount, 0));
  const ignoredNote = weekly && ignored.length && ws.overage <= 0.005 && !ws.reset
    ? notice('info', `${ignored.length} purchase${ignored.length === 1 ? '' : 's'} from last week ${ignored.length === 1 ? 'is' : 'are'} forgiven (${money(ignoredSum)}), so last week didn't go over.<div class="nt-a"><button class="link" data-act="overage-view">Review</button></div>`)
    : '';

  const forgivenNote = weekly && ws.forgiven > 0
    ? notice('info', `Last week's ${money(ws.forgiven)} over-spend is forgiven — it isn't trimming this week.<div class="nt-a"><button class="link" data-act="week-unreset">Bring the penalty back</button></div>`)
    : '';

  const estIncome = monthlyIncome(s, ui.month);
  const neutralBar = (name, act) => act === 'goto' || name === 'Income' || name === 'Savings';
  const moneyRow = (emoji, name, spent, total, act, id, hasBudget, open = false, sub = '') => {
    const inner = hasBudget
      ? `<div class="row"><span class="n">${esc(name)}</span><span class="a">${money(spent)} / ${money(total)}</span></div>
         <div class="bar ${neutralBar(name, act) ? '' : barClass(spent, total)}"><i style="width:${pct(spent, total)}%"></i></div>`
      : `<div class="row"><span class="n">${esc(name)}</span><span class="a">${money(spent)} spent</span></div>`;
    return `<button class="cat ${open ? 'open' : ''}" data-act="${act}" data-id="${esc(id)}"><div class="emoji">${emoji}</div><div class="body">${inner}${sub}</div><span class="chev">${icon('right')}</span></button>`;
  };
  // "Other" is the weekly-spending pool: the weekly budget (standard, ignoring any
  // card adjustment) minus the budgets of weekly categories that have their own
  // (e.g. Gas). Weekly categories WITHOUT a budget (e.g. Jaren) roll into Other as
  // sub-tiers instead of getting their own row.
  const paychecks = paydaysInMonth(ui.month, s.weekStartDay ?? 5);    // 4 or 5 this month
  const weeklyCats = s.categories.filter((c) => c.weekly);
  const budgetedWeeklySum = round(weeklyCats.reduce((a, c) => a + (cb(c) > 0 ? cb(c) : 0), 0));
  const rolled = weeklyCats.filter((c) => cb(c) <= 0);                 // unbudgeted weekly → Other
  const rolledIds = new Set(rolled.map((c) => c.id));
  const otherBudget = Math.max(0, round(s.weeklyBudget * paychecks - budgetedWeeklySum));
  const otherSpent = round(rolled.reduce((a, c) => a + (ms.byCat[c.id] || 0), 0));

  // Tapping a category expands its month's line items inline (not a jump to Activity).
  const monthList = monthTxs();
  const txsFor = (key) => (key === 'income' ? monthList.filter((t) => t.type === 'income')
    : key === 'savings' ? monthList.filter((t) => t.type === 'transfer' && t.category === 'savings')
    : monthList.filter((t) => t.type === 'expense' && t.category === key)).sort(sortByDate);
  // Header shown atop a dropdown: how far under/over budget this month.
  // goodOver = over the number is a good thing (income, savings).
  const dropHead = (spent, total, goodOver) => {
    if (!(total > 0)) return `<div class="du-note">${money(spent)} this month</div>`;
    const diff = round(total - spent);
    if (goodOver) return diff > 0.005
      ? `<div class="du-note">${money(diff)} to go · ${money(spent)} of ${money(total)}</div>`
      : `<div class="du-note good">${money(-diff)} over target · ${money(spent)} of ${money(total)}</div>`;
    return diff >= -0.005
      ? `<div class="du-note good">${money(diff)} under budget · ${money(spent)} of ${money(total)}</div>`
      : `<div class="du-note bad">${money(-diff)} over budget · ${money(spent)} of ${money(total)}</div>`;
  };
  const exRow = (emoji, name, spent, total, key, hasBudget, goodOver = false) => {
    const open = ui.openCat === key;
    let drop = '';
    if (open) { const l = txsFor(key); drop = `<div class="catdrop">${dropHead(spent, total, goodOver)}${l.length ? l.map((t) => txRow(t)).join('') : '<div class="empty">Nothing this month.</div>'}</div>`; }
    return moneyRow(emoji, name, spent, total, 'cat-toggle', key, hasBudget, open) + drop;
  };

  // This month's categories are what this month cost. A card balance is money
  // owed from whenever it was charged, so counting it here made a month you had
  // spent nothing in open as already over budget.
  const otherUsed = otherSpent;

  // Other's dropdown: the running total, then the weekly sub-tiers.
  const otherDrop = () => {
    const left = round(otherBudget - otherUsed);
    const head = `<div class="du-note ${left < 0 ? 'bad' : 'good'}">${money(otherSpent)} of ${money(otherBudget)} · ${left < 0 ? money(-left) + ' over' : money(left) + ' left'}</div>`;
    const groups = rolled.map((c) => ({ c, txs: monthList.filter((t) => t.type === 'expense' && t.category === c.id).sort(sortByDate), total: round(ms.byCat[c.id] || 0) })).filter((g) => g.txs.length);
    const subs = groups.map((g) => `<div class="subtier"><span class="st-g">${glyph(g.c)}</span><span>${esc(g.c.name)}</span><b>${money(g.total)}</b></div>${g.txs.map((t) => txRow(t)).join('')}`).join('');
    const empty = !subs ? '<div class="empty">Nothing in other weekly spending yet.</div>' : '';
    return `<div class="catdrop">${head}${subs}${empty}</div>`;
  };
  const otherRow = weeklyCats.length
    ? moneyRow(icon('receipt'), 'Other', otherUsed, otherBudget, 'cat-toggle', '__other', true, ui.openCat === '__other') + (ui.openCat === '__other' ? otherDrop() : '')
    : '';

  const savingsTarget = round(s.weeklySavings * paychecks);
  const list = [
    exRow(icon('moneyIn'), 'Income', ms.income, estIncome, 'income', true, true),
    ...s.categories.filter((c) => !rolledIds.has(c.id)).map((c) => { const bud = cb(c); return exRow(glyph(c), c.name, ms.byCat[c.id], bud, c.id, bud > 0); }),
    otherRow,
    exRow(icon('coins'), 'Savings', ms.savingsIn, savingsTarget, 'savings', savingsTarget > 0, true),
    billsAcctRow(moneyRow)
  ].join('');

  return `${header('Budget')}
    ${progressHTML()}
    ${hero}
    ${cardTrim}
    ${rollover}
    ${forgivenNote}
    ${ignoredNote}
    <button class="log-btn" data-act="log"><span class="plus">+</span> Log a purchase</button>
    <h2>${monthShort(ui.month)} · ${paychecks} paychecks</h2><div class="card">${list}</div>
    <div class="twobtn" style="margin-top:16px">
      <button class="btn block ${pend.length ? 'flag' : ''}" data-act="finish-loose">${icon('clock')}Loose logs${pend.length ? `<span class="badge">${pend.length}</span>` : ''}</button>
      <button class="btn block ${(s.returns || []).length ? 'flag' : ''}" data-act="returns-view">${icon('undo')}Returns${(s.returns || []).length ? `<span class="badge">${(s.returns || []).length}</span>` : ''}</button>
    </div>
    ${activityBlock()}`;
}

// `grouped` means a day heading above the row already carries the date, so the
// sub-line is free to say only what the purchase was.
function txRow(t, grouped) {
  let ico, label, sub, amt;
  if (t.type === 'income') { ico = icon('moneyIn'); label = t.note || 'Income'; sub = 'Income'; amt = `<div class="amt in">+${money(t.amount)}</div>`; }
  else if (t.type === 'transfer') { const x = tfer(t.category); const nm = x?.name || t.category; ico = glyph(x, 'swap'); label = t.note || nm; sub = t.note ? nm : 'Transfer'; amt = `<div class="amt xfer">${money(t.amount)}</div>`; }
  else { const c = cat(t.category); ico = glyph(c, 'receipt'); label = t.note || (c ? c.name : 'Purchase'); sub = c ? c.name : t.category; amt = `<div class="amt">${money(t.amount)}</div>`; }
  const ccDot = (t.type === 'expense' && t.pay === 'credit' ? ` <span class="cc-dot" title="Credit card">${icon('card')}</span>` : '')
    + (t.returned > 0 ? ' <span class="ex-tag ret">returning</span>' : '')
    + (t.exAvg ? ' <span class="ex-tag" title="Excluded from average">excl. avg</span>' : '');
  const dateStr = tightDate(parseYmd(t.date));
  const picked = sel.ids.has(t.id);
  return `<div class="tx${picked ? ' selected' : ''}">
    <button class="selbox${picked ? ' on' : ''}" data-act="tx-toggle" data-id="${esc(t.id)}" aria-pressed="${picked}" aria-label="Select for total"></button>
    <button class="tx-main" data-act="tx" data-id="${esc(t.id)}"><div class="emoji">${ico}</div>
    <div class="body"><div class="t">${esc(label)}${ccDot}</div><div class="s">${grouped === true ? (sub ? esc(sub) : dateStr) : (sub ? esc(sub) + ' · ' : '') + dateStr}</div></div>${amt}<span class="chev">${icon('right')}</span></button></div>`;
}

// The Home row for the bills account. "Transferred this month / monthly total"
// was the wrong pair of numbers: what you need to know is how full the account
// is against what is about to leave it, and how much short of the 1st you are.
function billsAcctRow(moneyRow) {
  const bp = billsProjection(S(), store.txs, new Date());
  const by = tightDate(parseYmd(bp.firstDue));
  const sub = !bp.hasBal
    ? `<div class="catsub">Add your balance to track this</div>`
    : bp.covered
      ? `<div class="catsub good">${icon('check')}Covered through ${by}${bp.surplus > 0.005 ? ` · ${money(bp.surplus)} to spare` : ''}</div>`
      : `<div class="catsub bad">${icon('alert')}<b>${money(bp.shortfall)} short</b> by ${by}${
          bp.fridays > 0 ? ` · ${money(bp.weeklyNeeded)} a week` : ''}</div>`;
  return moneyRow(icon('landmark'), 'Bills account', bp.hasBal ? bp.bal : 0, bp.upcoming,
    'goto', 'plan', bp.hasBal && bp.upcoming > 0.005, false, sub);
}

function billsAcctCard(s, now = new Date()) {
  const bp = billsProjection(s, store.txs, now);
  const asOfLabel = bp.hasBal ? 'as of ' + tightDate(parseYmd(bp.asOf)) + (bp.staleDays >= 1 ? ` · ${bp.staleDays} day${bp.staleDays === 1 ? '' : 's'} ago` : '') : 'enter your bank balance to start';
  const firstLabel = tightDate(parseYmd(bp.firstDue));
  const verdict = !bp.hasBal ? ''
    : bp.covered
      ? `<b class="goodtext">Covered · ${money(bp.surplus)} to spare</b>`
      : `<b class="negtext">Short ${money(bp.shortfall)}</b>`;

  const upRows = bp.upList.length
    ? bp.upList.map((b) => `<div><span>${b.when === 'first' ? `<span class="duedot" aria-label="due first"></span>` : ''}${esc(b.name)}${b.when === 'first' ? ` · ${firstLabel}` : ' · ' + ordinal(b.day)}</span><b>${money(b.amount)}</b></div>`).join('')
    : `<div><span class="muted">Nothing due before ${firstLabel}</span><b>${money(0)}</b></div>`;

  const lessLump = bp.overfund > 0.005 ? ` <span class="nw">· ${money(bp.overfund)} total</span>` : '';
  const compare = !bp.hasBal ? '' : `
    <div class="ccbreak" style="margin-top:10px">
      <div><span>Weekly transfer needed</span><b>${money(bp.weeklyNeeded)}</b></div>
      <div><span>On the table (your plan)</span><b>${money(bp.onTable)}</b></div>
      <div class="tot"><span>${bp.diff > 0.005 ? 'Transfer more' : bp.diff < -0.005 ? 'You can move less' : 'Right on plan'}</span>
        <b class="${bp.diff > 0.005 ? 'negtext' : 'goodtext'}">${Math.abs(bp.diff) < 0.005 ? '—' : `<span class="nw">${money(Math.abs(bp.diff))}/wk</span>` + lessLump}</b></div>
    </div>`;

  const staleNote = bp.hasBal && bp.staleDays >= 3
    ? notice('warn', `Balance is ${bp.staleDays} days old — re-enter it.`, ' style="margin-top:8px"')
    : '';

  return `<div class="card">
    <div class="field"><label>Bills account balance<br><span class="muted" style="font-size:.8rem">${asOfLabel}</span></label>
      <input type="text" inputmode="decimal" value="${bp.hasBal ? fmtNum(bp.bal) : ''}" placeholder="0" data-billsbal></div>
    ${staleNote}
    ${bp.hasBal ? `<div class="week" style="margin-top:2px"><span class="muted">${bp.fridays} Friday${bp.fridays === 1 ? '' : 's'} left in ${bp.monthName}</span>${verdict}</div>
    <div class="ccbreak" style="margin-top:8px">
      ${upRows}
      <div class="tot"><span>Need by ${firstLabel}</span><b>${money(bp.upcoming)}</b></div>
    </div>
    ${compare}
    <div class="note" style="margin:8px 0 0">${bp.covered
      ? `Covered through ${bp.nextMonthName} 1st · ${money(bp.surplus)} to spare.`
      : `Move ${money(bp.weeklyNeeded)} each of the ${bp.fridays} Friday${bp.fridays === 1 ? '' : 's'} left to cover the ${money(bp.shortfall)} gap.`}</div>`
    : `<div class="note" style="margin:8px 0 0">Enter your bills-account balance to see the weekly transfer needed.</div>`}
  </div>`;
}


/**
 * Mark this payday's card payment finished, or re-open it, at any time.
 *
 * The question used to be asked once, right after logging a payment, and never
 * again — so changing your mind, or deciding later that you're done for the
 * week, had no way of being said.
 */
function weekDoneRow() {
  const s = S();
  const w = weekPaidState(s, store.txs, new Date(), s.weekStartDay ?? 5);
  const when = parseYmd(w.payday).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const marked = s.cc.paidThrough === w.payday;
  const more = s.cc.paidThrough === 'more:' + w.payday;

  if (marked || (w.paid && !more)) {
    return `<div class="note" style="margin-top:10px">${w.amount > 0.005
      ? `${money(w.amount)} paid towards the card for ${when}.`
      : `Marked done for ${when} without a payment.`}
      <button class="link" data-act="cc-week-more">I'll put more towards it</button></div>`;
  }
  return `<button class="btn block" data-act="cc-week-done" style="margin-top:8px">${icon('check')}Done paying the card for ${when}</button>
    ${more ? `<div class="note">You said more was coming this week${w.amount > 0.005 ? ` — ${money(w.amount)} so far` : ''}.</div>` : ''}`;
}

function payoffScheduleHTML(sch) {
  if (!sch.payments.length) return '';
  const thisFri = ymd(nextPayday(new Date(), S().weekStartDay ?? 5));
  const dated = (d) => { const x = parseYmd(d); return x.toLocaleDateString('en-US', x.getFullYear() === new Date().getFullYear()
    ? { weekday: 'short', month: 'short', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); };
  const label = (d) => d === thisFri ? `This ${dated(d)}` : dated(d);
  // Three numbers per payday: what the plan asks, what you're changing it by,
  // and what you'd actually pay. The adjustment is the one you reach for most,
  // but the planned figure stays editable too.
  const base = sch.autoPerWeek;
  const edits = S().cc.planEdits || {};
  const rows = sch.payments.map((p) => {
    const paid = !!p.paid;
    // The last payment is whatever is left, which isn't an adjustment you made.
    const trimmed = !p.manual && p.amount < base - 1;   // a rounding cent isn't "what's left" 
    const plan = paid || trimmed ? p.amount : base;
    // Read the adjustment from what you typed, not from what was scheduled: the
    // balance caps the payment, and rewriting your number to match that cap made
    // it impossible to type a round figure.
    const asked = edits[p.date];
    const shown = p.manual && asked != null ? round(asked) : p.amount;
    const delta = p.manual && asked != null ? round(asked - base) : 0;
    const capped = p.manual && asked != null && asked - p.amount > 0.005;
    const tag = paid ? ` <span class="paidtag">${icon('check')}Paid</span>`
      : p.manual ? ' <span class="mantag">edited</span>'
      : trimmed ? ' <span class="mantag">what\'s left</span>' : '';
    const revert = p.manual && !paid ? `<button class="btn block" data-act="cc-pay-clear" data-id="${p.date}" style="margin-top:8px">${icon('reset')}Back to the plan</button>` : '';
    if (paid) {
      return `<div class="sch-row paid"><div class="sch-d">${label(p.date)}${tag}</div>
        <div class="sch-n"><b class="sch-tot">${money(p.amount)}</b></div></div>`;
    }
    // Closed, a payday is just a date and what you'd pay. Open it to change it.
    return `<details class="sch-row${p.manual ? ' man' : ''}" ${openAttr('pay-' + p.date)}>
      <summary><span class="sch-d">${label(p.date)}${tag}</span><b class="sch-tot">${money(shown)}</b><span class="chev">${icon('right')}</span></summary>
      <div class="sch-edit">
        <div class="se-row"><span>Plan</span><b>${money(plan)}</b></div>
        <div class="se-row"><span>Adjust by</span>
          <span class="se-in"><span class="op">${delta < 0 ? '−' : '+'}</span>
          <input class="ccinput adj${delta ? ' on' : ''}" type="text" inputmode="decimal" value="${delta ? fmtNum(Math.abs(delta)) : ''}" placeholder="0" data-cc-delta="${p.date}" aria-label="Adjustment"></span></div>
        <div class="se-row tot"><span>Pay this Friday</span>
          <span class="se-in"><input class="ccinput tot" type="text" inputmode="decimal" value="${fmtNum(shown)}" data-cc-pay="${p.date}" aria-label="Total to pay"></span></div>
        ${capped ? `<div class="note">${money(p.amount)} clears the whole balance, so that's all that would actually go.</div>` : ''}
        ${revert}
      </div></details>`;
  }).join('');
  const endD = sch.payoffDate || sch.end;
  const head = `<div class="week schhead"><span class="muted">Payoff plan · ${sch.weeks} payment${sch.weeks === 1 ? '' : 's'}</span><b class="goodtext">clear by ${tightDate(parseYmd(endD))}</b></div>`;

  // Where the repeated figure comes from. It's just the balance shared out, but
  // nothing on the page said so.
  const manual = sch.payments.filter((p) => p.manual && !p.paid);
  const manualSum = round(manual.reduce((a, p) => a + p.amount, 0));
  const paidSum = round(sch.payments.filter((p) => p.paid).reduce((a, p) => a + p.amount, 0));
  // The weekly figure comes from what you set aside, so that's what this says —
  // the number of payments is the consequence, not the divisor.
  const why = sch.autoPerWeek > 0.005 ? `<div class="note" style="margin:2px 0 8px">${
      paidSum > 0.005 ? `${money(paidSum)} already paid. ` : ''
    }<b>${money(sch.autoPerWeek)}</b> a week${manual.length ? `, plus ${money(manualSum)} you added by hand,` : ''} clears the ${money(sch.balance)} left.</div>`
    : '<div class="note" style="margin:2px 0 8px">Nothing is set aside for the card each week, so there is no schedule yet.</div>';

  // What the edits actually buy you, and what to do about it.
  const d = (x) => tightDate(parseYmd(x));
  // An adjustment's only job is to move the finish line, so that's all this says.
  const earlier = sch.edited && sch.plannedEnd && sch.payoffDate && sch.payoffDate < sch.plannedEnd;
  const later = sch.edited && sch.plannedEnd && sch.payoffDate && sch.payoffDate > sch.plannedEnd;
  const outcome = !sch.edited ? ''
    : earlier ? `<div class="warn soft good" style="margin:10px 0 0">
        <b>${d(sch.payoffDate)} instead of ${d(sch.plannedEnd)}.</b>
        Paying these amounts clears the card ${Math.round((parseYmd(sch.plannedEnd) - parseYmd(sch.payoffDate)) / 604800000)} week(s) sooner.</div>`
    : later ? `<div class="warn soft" style="margin:10px 0 0">
        <b>${d(sch.payoffDate)} instead of ${d(sch.plannedEnd)}.</b>
        Paying less now pushes the finish back.</div>`
    : '';

  return `<div class="plan">
    ${head}
    ${why}
    <div class="sched">${rows}</div>
    ${outcome}</div>`;
}

/**
 * One editor, not a menu of plans: each source says what share of itself goes
 * to the card, and the totals underneath show whether that covers the payment
 * actually due this Friday.
 */
function mixEditor(cp) {
  const m = cp.mix;
  const rows = [
    ['left', 'Leftover', m.pct.left, m.fromLeft, m.leftOver, cp.extra],
    ['spend', 'Spending', m.pct.spend, m.fromSpend, m.newSpend, S().weeklyBudget || 0],
    ['save', 'Savings', m.pct.save, m.fromSave, m.newSave, S().weeklySavings || 0],
  ].map(([k, label, pct, gives, keeps, pot]) => `<div class="sp-row"><label>${label}
      <div class="sp-s">${money(gives)} of ${money(pot)} to the card</div></label>
    <input type="text" inputmode="decimal" value="${fmtNum(pct)}" data-splitpct="${k}" aria-label="${label} percent"><span>%</span>
    <input type="text" inputmode="decimal" value="${fmtNum(keeps)}" data-splitamt="${k}" aria-label="${label} left"></div>`).join('');

  return `<div class="splitpct">
    ${rows}
    <div class="note">What share of each goes to the card. 100% leaves nothing; the box on the right is what you'd keep, and setting either one moves the other.</div>
    <div class="se-row tot" style="border-top:1px solid var(--hair);margin-top:8px;padding-top:9px">
      <span>The weekly payment</span><b>${money(cp.perWeek)}</b></div>
    <div class="se-row"><span>These free</span><b class="${m.short > 0 ? 'negtext' : 'goodtext'}">${money(m.freed)}</b></div>
    <div class="note" style="margin-top:4px">Adjusting a payday is money from elsewhere, so it isn't counted here.</div>
    <div class="note" style="margin-top:6px">${m.short > 0
      ? `<b class="negtext">${money(m.short)} short</b> of the weekly payment.`
      : m.over > 0 ? `Covers it, with ${money(m.over)} over — that goes to the card too, clearing it sooner. Lower a percentage to keep it instead.` : 'Covers it exactly.'}</div>
    ${m.short > 0 ? `<button class="btn block" data-act="cc-split-cover" style="margin-top:8px">Set these to cover it</button>` : ''}
  </div>`;
}

function cardSection() {
  const s = S(), now = new Date();
  const cc = s.cc, auto = cc.mode !== 'manual';
  const det = cardDetail(s, store.txs);
  const cyc = cycleWindow(now);
  const wp = weekPlan(s, store.txs, now);
  const cp = wp.cp;          // the same figures the weekly plan is built from
  const diff = round((cc.manual || 0) - det.computed);

  // Does the log agree with the bank? Loose card charges count: the bank has
  // already billed them, they just aren't categorised yet.
  const rec = cardReconcile();
  const agrees = rec && Math.abs(rec.diff) < 0.01;
  const settles = rec && rec.pend && Math.abs(Math.abs(rec.diff) - rec.pend) < 0.02;
  const recStrip = !rec ? '' : `<div class="recbox ${agrees ? 'ok' : ''}">
    <div class="rb-row"><span>${esc(rec.name || 'Your card')} says</span><b>${money(rec.bank)}</b></div>
    <div class="rb-row"><span>Your log${rec.loose ? ` · ${money(rec.computed)} tracked + ${money(rec.loose)} not finished yet` : ''}</span><b>${money(rec.ours)}</b></div>
    ${agrees ? '<div class="rb-ok">These agree ✓</div>' : `
      <div class="rb-row diff"><span>Your log is ${money(Math.abs(rec.diff))} ${rec.diff < 0 ? 'higher' : 'lower'} than the bank</span><b class="negtext">${rec.diff < 0 ? '+' : '−'}${money(Math.abs(rec.diff))}</b></div>
      ${settles
        ? `<div class="note" style="margin:6px 0 0">That gap is exactly what's pending. The bank hasn't posted it yet, so it settles itself — matching now would only have to be undone.</div>`
        : `<button class="btn block" data-act="cc-match" style="margin-top:9px">Match the bank · set the tracked balance to ${money(rec.target)}</button>`}`}
  </div>`;
  const hasEdits = cc.planEdits && Object.keys(cc.planEdits).length > 0;

  // Two different ways to fall short, which need different answers.
  //   impossible — the plan asks for more than every penny you have.
  //   not set high enough — it's reachable, this choice just doesn't reach it.

  const planBlock = wp.cardBalance > 0 ? `
    <div class="week"><span class="muted">Pay off ${money(cp.balance)}</span><b>${money(cp.perWeek)}/Friday</b></div>
    ${cp.perWeek <= 0.005 ? '<div class="warn soft">Nothing is going to the card, so the balance stays where it is. Raise a percentage below to start clearing it.</div>' : ''}
    ${wp.owed - cp.balance > 0.005 ? `<div class="note" style="margin:2px 0 8px">You owe ${money(wp.owed)}. ${money(round(wp.owed - cp.balance))} of that is this week's budgeted spending, which your weekly budget already covers, so the paydown plan works on the rest.</div>` : ''}
    <details class="collapse" ${openAttr('cc-strategy')}><summary>Where the money comes from · <b class="${cp.mix.short > 0 ? 'negtext' : 'goodtext'}">${money(cp.mix.freed)} of ${money(cp.perWeek)}</b></summary>
      ${mixEditor(cp)}</details>
    ${payoffScheduleHTML(wp.sch)}
    ${weekDoneRow()}
    ${hasEdits ? `<button class="btn block" data-act="cc-edits-reset" style="margin-top:8px">${icon('reset')}Clear manual payment edits</button>` : ''}
    <hr class="sep">` : '';

  // One place to say what the card is, and the working underneath it. There used
  // to be five ways in here to move this number — a starting balance, an editable
  // "purchases since", a reset button, a mode toggle and Match — most of which
  // did the same thing by different routes.
  const setup = auto ? `
      <div class="field"><label>What the card actually is<br><span class="muted" style="font-size:.8rem">${det.asOf ? 'last set ' + tightDate(parseYmd(det.asOf)) : 'type it once and tracking takes over'}</span></label>
        <input type="text" inputmode="decimal" value="${fmtNum(cc.start || '')}" placeholder="0" data-cc="start"></div>
      <div class="ccbreak">
        <div><span>Set to</span><b>${money(det.start)}</b></div>
        <div><span>+ purchases since${det.adj ? ' <small>(incl. ' + money(det.adj) + ' matched)</small>' : ''}</span><b>${money(det.credit)}</b></div>
        <div><span>− card payments since</span><b>${money(det.paid)}</b></div>
        ${det.pendRet > 0.005 ? `<div><span>− planned returns</span><b>${money(det.pendRet)}</b></div>` : ''}
        <div class="tot"><span>Current balance</span><b>${money(det.computed)}</b></div></div>`
    : `
      <div class="field"><label>Your current balance<br><span class="muted" style="font-size:.8rem">tracking is off; this is the number used</span></label>
        <input type="text" inputmode="decimal" value="${fmtNum(cc.manual || '')}" placeholder="0" data-cc="manual"></div>
      <div class="ccbreak"><div class="tot"><span>What tracking would say</span><b>${money(det.computed)}</b></div>
        <div><span>Difference</span><b class="${diff ? 'negtext' : ''}">${diff === 0 ? 'matches' : (diff > 0 ? '+' : '−') + money(Math.abs(diff)).replace('-', '')}</b></div></div>`;

  const modeToggle = `<button class="link ccmode" data-act="cc-mode" data-id="${auto ? 'manual' : 'auto'}">${
    auto ? 'Turn off tracking and just type the balance' : 'Track it from your purchases instead'}</button>`;

  // Planned returns that will credit this card — shown right alongside the balance.
  const cardRets = (s.returns || []).filter((r) => (r.pay || 'credit') !== 'cash');
  const retTotal = round(cardRets.reduce((a, r) => a + Math.abs(r.amount || 0), 0));
  const retBlock = cardRets.length ? `
    <button class="retstrip" data-act="returns-view">
      <span class="rs-n">${cardRets.length} return${cardRets.length === 1 ? '' : 's'} still to make</span>
      <b>${money(retTotal)}</b><span class="rs-go">Review ›</span></button>` : '';

  return `<div class="card">
    ${recStrip}
    ${wp.cardBalance > 0 ? planBlock : '<div class="note" style="margin:0 0 8px">No balance to pay off right now.</div>'}
    ${retBlock}
    ${setup}
    ${modeToggle}
    <div class="note">Statement closes the ${ordinal(cyc.endDay)} · cycle ${tightDate(parseYmd(cyc.start))} – ${tightDate(parseYmd(cyc.end))}</div>
    <button class="btn block" data-act="log-xfer" data-id="card">+ Log a card payment</button></div>`;
}

// The monthly bills list (due on the 1st, then later), used in the Plan tab.
function billsListHTML(s) {
  const byDay = [...s.bills].sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
  const first = byDay.filter((x) => x.day === 1), later = byDay.filter((x) => x.day !== 1);
  const tot = (l) => round(l.reduce((a, x) => a + billAmount(x), 0));
  const billRow = (x) => `<div class="bill"><div class="d-badge">${x.day}</div><div class="body"><div class="n">${esc(x.name)}</div><div class="d">Auto-pays the ${ordinal(x.day)}${x.useAvg && x.history && x.history.length ? ' · 12-mo avg' : ''}</div></div><div class="amt">${money(billAmount(x))}</div></div>`;
  return `<div class="bill-sub">Due on the 1st · ${money(tot(first))}</div><div class="card">${first.map(billRow).join('') || '<div class="empty">Nothing due on the 1st.</div>'}</div>
    ${later.length ? `<div class="bill-sub">Later in the month · ${money(tot(later))}</div><div class="card">${later.map(billRow).join('')}</div>` : ''}
    `;
}

// Merge the (persisted) what-if draft over the computed recommendation.
// Spending is "live": its recommended value is what you've actually spent this week
// (so a reset snaps it to reality, freeing the rest of the budget to leftover).
const planNow = () => addDays(new Date(), (ui.weekOff || 0) * 7);
const planKey = () => weekStart(planNow(), S().weekStartDay ?? 5);

// The edits for the week on screen. Seeded from what was saved for that week, so
// stepping back shows the plan that week actually had, not this week's numbers.
function planEdits() {
  const k = planKey();
  if (!ui.planDraft[k]) ui.planDraft[k] = { ...((S().weekPlans || {})[k] || {}) };
  return ui.planDraft[k];
}

// Committed on change rather than per keystroke: this syncs to every device.
function commitPlan() {
  const k = planKey(), e = { ...planEdits() };
  const all = { ...(S().weekPlans || {}) };
  if (Object.keys(e).length) all[k] = e; else delete all[k];
  S().weekPlans = all;
  saveSettings(false);   // no redraw: this fires on blur, mid-tap
}

function planWeekLabel() {
  return weekSpan(parseYmd(weekStart(planNow(), S().weekStartDay ?? 5)));
}

function planWeekSub() {
  const o = ui.weekOff || 0;
  if (o === 0) return 'This week';
  if (o === -1) return 'Last week';
  if (o === 1) return 'Next week';
  return o < 0 ? `${-o} weeks ago` : `In ${o} weeks`;
}

function planValues() {
  const now = planNow();
  const wp = weekPlan(S(), store.txs, now);
  const rc = wp.rec, d = planEdits();
  const hasCard = wp.cardBalance > 0;
  const liveSpend = round(weekStats(S(), store.txs, now).spent);
  const live = ui.planLive !== false;
  let rec = live ? { ...rc, everyday: liveSpend } : rc;   // live = actual spent; off = budgeted
  // Only this week can show a live balance; a past or future week has none.
  const sa = S().spendAcct || {};
  const liveBal = (ui.weekOff === 0 && typeof sa.bal === 'number') ? round(sa.bal) : null;
  const payLive = ui.payLive !== false && liveBal != null;
  if (payLive) rec = { ...rec, pay: liveBal };
  const v = (f) => (d[f] !== undefined ? d[f] : rec[f]);
  const pay = v('pay'), bills = v('bills'), groceries = v('groceries'), everyday = v('everyday'), savings = v('savings'), extra = v('extra');
  const leftover = round(pay - bills - groceries - everyday - savings - extra);
  return { wp, hasCard, live, liveSpend, budgetSpend: rc.everyday, payLive, liveBal, spendName: sa.name,
    pay, bills, groceries, everyday, savings, extra, leftover };
}

// The plan's verdict is an inline message like every other one, so it takes the
// same shape: icon column, tinted panel.
function calloutHTML(leftover) {
  const body = leftover < 0
    ? `You're <b>${money(-leftover)}</b> short this week — trim a line above, or send less of it to the card.`
    : `You've got <b>${money(leftover)}</b> left over this week after everything.`;
  return `${icon(leftover < 0 ? 'alert' : 'check')}<div class="nt-b">${body}</div>`;
}

// Live update of the derived cells while the user edits — no save, no full re-render.
function planRecalc() {
  const p = planValues();
  const cb = $('#plan-combined'); if (cb) cb.textContent = money(round(p.everyday + p.extra));
  const lo = $('#plan-leftover'); if (lo) lo.textContent = money(p.leftover);
  const loRow = $('#plan-leftover-row'); if (loRow) { loRow.classList.toggle('neg', p.leftover < 0); loRow.classList.toggle('total', p.leftover >= 0); }
  const co = $('#plan-callout'); if (co) { co.className = 'notice ' + (p.leftover < 0 ? 'bad' : 'good'); co.innerHTML = calloutHTML(p.leftover); }
  const rb = $('#plan-reset-btn'); if (rb) rb.hidden = false;
}

function planTab() {
  const s = S(), p = planValues(), wp = p.wp, st = wp.standard, rc = wp.rec, sch = wp.sch, bt = wp.bt;
  const edited = Object.keys(planEdits()).length;
  const stdVal = { pay: st.pay, bills: st.bills, groceries: st.groceries, everyday: st.everyday, savings: st.savings, extra: st.extra };
  const edq = (field) => planEdits()[field] !== undefined;    // has a what-if edit?
  // Always show the reset-to-recommended ↺ (consistent columns + resettable even with a custom value).
  const resetBtn = (field) => `<button class="cellx" data-act="plan-reset-field" data-id="${field}" title="Reset to recommended" aria-label="Reset to recommended">${icon('reset')}</button>`;
  const erow = (label, field, extra = '') => `<div class="trow"><span>${label}</span><span class="b">${money(stdVal[field])}</span><span class="n"><input class="plancell" data-plan="${field}" type="text" inputmode="decimal" placeholder="0" value="${fmtNum(p[field] || '')}">${resetBtn(field)}<button class="cellx" data-act="plan-clear" data-id="${field}" title="Clear">✕</button></span></div>${extra}`;

  const goal = weeklyGoal(s);
  const goalRow = `<div class="goalrow ${goal != null ? 'on' : ''}">
    <div class="g-n">Weekly spending goal<div class="g-s">${goal != null
      ? 'Yours — overrides the card trim'
      : `Working it out for you · ${money(wp.rec.everyday)} this week`}</div></div>
    <input type="text" inputmode="decimal" placeholder="auto" value="${goal != null ? fmtNum(goal) : ''}" data-weeklygoal>
    ${goal != null ? `<button class="cellx" data-act="goal-clear" title="Back to automatic" aria-label="Back to automatic">${icon('reset')}</button>` : ''}</div>`;

  const weekNav = `<div class="weeknav">
    <button data-act="plan-week" data-id="-1" aria-label="Previous week">‹</button>
    <div class="wk"><div class="wk-r">${planWeekLabel()}</div><div class="wk-s">${planWeekSub()}</div></div>
    <button data-act="plan-week" data-id="1" aria-label="Next week">›</button></div>
    ${ui.weekOff ? '<button class="btn block" data-act="plan-week" data-id="0" style="margin:0 0 12px">Back to this week</button>' : ''}`;

  // Show what the card paydown is actually made of.
  const cuts = [
    wp.spendCut > 0.005 ? `${money(wp.spendCut)} less spending` : '',
    wp.saveCut > 0.005 ? `${money(wp.saveCut)} less saving` : '',
    wp.fromLeftover > 0.005 ? `${money(wp.fromLeftover)} of your leftover` : ''
  ].filter(Boolean).join(' + ');
  const cardNote = wp.cardBalance > 0
    ? `Card paydown <b>${money(rc.extra)}</b>${cuts ? ` = ${cuts}` : ' from your leftover'} · balance ${money(sch.balance)}`

    : '';

  // Indented editable sub-row (used inside the merged Spending + card group).
  // `std` lets us override the Standard-week value (a perfect standard week has no card debt).
  const subrow = (label, field, std = stdVal[field]) => `<div class="trow sub"><span>↳ ${label}</span><span class="b">${money(std)}</span><span class="n"><input class="plancell" data-plan="${field}" type="text" inputmode="decimal" placeholder="0" value="${fmtNum(p[field] || '')}">${resetBtn(field)}<button class="cellx" data-act="plan-clear" data-id="${field}" title="Clear">✕</button></span></div>`;

  // Live toggle: Spending shows what you've actually spent this week (live) or your
  // planned budget. Tapping flips between the two; the Recommended/reset follows it.
  const liveChip = `<div class="rowact"><button class="chipbtn ${p.live ? 'on' : ''}" data-act="plan-live">${p.live ? `${icon('bolt')}Live · ${money(p.liveSpend)} spent — tap for budget` : `📋 Budget · ${money(p.budgetSpend)} — tap for live`}</button></div>`;

  // Spending + credit card: one pool, with the spend and card-paydown pieces inside it.
  // A perfect standard week stays within the spending budget and carries no card
  // balance, so the card-paydown Standard column is 0 (the spare shows up in Leftover).
  const spendCardGroup = p.hasCard
    ? `<div class="trow grouphdr"><span>Spending + credit card</span><span class="b">${money(st.everyday)}</span><span class="n" id="plan-combined">${money(p.everyday + p.extra)}</span></div>
       ${subrow('Spending', 'everyday')}
       ${liveChip}
       ${subrow('Card paydown', 'extra', 0)}`
    : `${erow('Everyday spending', 'everyday', liveChip)}${erow('Leftover', 'extra')}`;

  // Where the trimmed spending number actually comes from.
  const pw = weekStats(s, store.txs);
  const trimNote = pw.trimmedByCard > 0
    ? `<p class="note">Weekly ${money(pw.planBudget)} − ${money(pw.trimmedByCard)} freed for the card = <b>${money(pw.baseBudget)}</b> to spend.</p>`
    : '';
  const plannerBody = `
    ${weekNav}
    ${goalRow}
    <div class="card plan-table">
      <div class="trow head"><span></span><span class="b">Standard</span><span class="n">Recommended</span></div>
      ${erow('Paycheck', 'pay', p.liveBal == null ? '' : `<div class="rowact"><button class="chipbtn ${p.payLive ? 'on' : ''}" data-act="pay-live">${
        p.payLive ? `${icon('landmark')}${esc(p.spendName || 'Spending')} · ${money(p.liveBal)} — tap for your paycheck`
                  : `${icon('clipboard')}Paycheck · ${money(st.pay)} — tap for the account balance`}</button></div>`)}
      ${erow('To bills account', 'bills', bt.hasBal ? `<div class="rowact"><button class="chipbtn" data-act="plan-bills-needed" data-id="${bt.weeklyNeeded}">Use needed · ${money(bt.weeklyNeeded)}</button></div>` : '')}
      ${erow('Groceries', 'groceries')}
      ${spendCardGroup}
      ${erow('Savings', 'savings')}
      <div class="trow ${p.leftover < 0 ? 'neg' : 'total'}" id="plan-leftover-row"><span>Left this week</span><span class="b">${money(p.hasCard ? st.extra : 0)}</span><span class="n" id="plan-leftover">${money(p.leftover)}</span></div>
    </div>
    <div class="notice ${p.leftover < 0 ? 'bad' : 'good'}" id="plan-callout">${calloutHTML(p.leftover)}</div>
    <button class="btn block" id="plan-reset-btn" data-act="plan-reset" ${edited ? '' : 'hidden'}>${icon('reset')}Reset to recommended</button>
    ${trimNote}
    ${cardNote ? `<p class="note">${cardNote}</p>` : ''}`;

  // Each area is a collapsible section. The weekly planner is open by default; the
  // rest start collapsed. (Native <details>, so open/closed is remembered per tap.)
  const sec = (title, body, open = false) => `<details class="psec" ${openAttr('psec-' + title.replace(/[^a-z]/gi, '').slice(0, 20), open)}><summary><span class="psec-t">${title}</span><span class="psec-caret">${icon('right')}</span></summary><div class="psec-body">${body}</div></details>`;
  const billsAcctBody = billsAcctCard(s) + `<button class="btn block" data-act="log-xfer" data-id="bills" style="margin-top:8px">+ Log a transfer to the bills account</button>`;
  // Bare, the row looked unfinished next to the three that carry a figure.
  const baTag = !bt.hasBal ? ' · add your balance'
    : bt.covered ? ' · covered through ' + tightDate(parseYmd(bt.firstDue))
    : ` · ${money(bt.shortfall)} short by ${tightDate(parseYmd(bt.firstDue))}`;

  return `${header('Plan', false)}
    ${sec("This week's plan", plannerBody, true)}
    ${sec(`Credit card · ${money(cardBalance(s, store.txs))}`, cardSection())}
    ${sec(`Bills account${baTag}`, billsAcctBody)}
    ${sec(`Monthly bills · ${money(billsTotal(s))}`, billsListHTML(s))}`;
}

// ---------- Finance: loan payoff planner + investment what-if ----------
const loanById = (id) => S().finance.loans.find((l) => l.id === id);

function finance() {
  const now = new Date();
  const loans = S().finance.loans.filter((l) => !l.deleted);
  const stats = loans.map((l) => [l, loanStats(l, now)]);
  const active = stats.filter(([, st]) => !st.paidOff);
  const paidCount = stats.length - active.length;
  const totalDebt = round(active.reduce((a, [, st]) => a + st.balance, 0));
  const totalInterest = round(active.reduce((a, [, st]) => a + st.interestRemaining, 0));
  const totalSaved = round(active.reduce((a, [, st]) => a + Math.max(0, st.interestSaved), 0));
  return `${header('Finance', false)}
    <div class="finhero">
      <div class="fh-label">Total debt</div>
      <div class="fh-big${fit(money(totalDebt))}">${money(totalDebt)}</div>
      <div class="fh-sub">${active.length} active loan${active.length === 1 ? '' : 's'}${paidCount ? ` · ${paidCount} paid off` : ''}</div>
      <div class="fh-grid">
        <div><span>Interest left</span><b>${money(totalInterest)}</b></div>
        <div><span>Saving with extra</span>${totalSaved > 0
          ? `<b class="goodtext">${money(totalSaved)}</b>`
          : '<b class="fh-none">nothing extra yet</b>'}</div>
      </div>
    </div>
    <h2>Loans</h2>
    ${stats.map(([l, st]) => financeLoanCard(l, st)).join('')}
    <button class="btn block" data-act="loan-add" style="margin-top:4px">+ Add a loan</button>
    ${financeInvest(now)}`;
}

function financeLoanCard(loan, st) {
  const open = ui.openLoan === loan.id, paid = st.paidOff;
  const head = `<button class="loan-head" data-act="loan-toggle" data-id="${loan.id}">
    <div class="emoji">${glyph(loan, 'cash')}</div>
    <div class="body">
      <div class="row"><span class="n">${esc(loan.name)}</span><span class="a">${paid ? '<b class="goodtext">Paid off</b>' : money(st.balance)}</span></div>
      <div class="bar${paid ? ' done' : ''}"><i style="width:${st.paidPct}%"></i></div>
      <div class="du-note">${paid ? `Paid off${loan.lender ? ` · ${esc(loan.lender)}` : ''}` : `${Math.round(st.paidPct)}% paid · ${st.payoff ? moYr(st.payoff) : NEVER}${loan.lender ? ` · ${esc(loan.lender)}` : ''}`}</div>
    </div><span class="chev ${open ? 'down' : ''}">${icon('right')}</span></button>`;
  if (!open) return `<div class="card loan ${paid ? 'done' : ''}">${head}</div>`;

  const extra = loan.extra || 0;
  // Schedule: current month at the top; earlier months collapse into a dropdown
  // (still editable there, e.g. to mark a month you didn't actually pay extra).
  // With an "extra every month" scenario, each upcoming month shows the proposed
  // extra as a PENDING suggestion with ✓ (lock it) / ✕ (skip) / type a custom amount.
  // Locked months are stored per-date, so changing the scenario never touches them.
  const mStart = ymd(new Date()).slice(0, 7) + '-01';
  const pivot = (() => { const i = st.rows.findIndex((r) => r.date >= mStart); return i < 0 ? st.rows.length : i; })();
  const pastRows = st.rows.slice(Math.max(0, pivot - 12), pivot);
  const futRows = st.rows.slice(pivot, pivot + 18);
  const moreFut = st.rows.length - (pivot + 18);
  const exCell = (r) => {
    const locked = loan.extras[r.date] != null;
    const pending = r.future && !locked && extra > 0;
    const val = locked ? fmtNum(loan.extras[r.date]) : (pending ? fmtNum(extra) : '');
    const inp = `<input class="fin-num${pending ? ' pending' : ''}" type="text" inputmode="decimal" placeholder="0" value="${val}" data-loanpay="${loan.id}|${r.date}">`;
    if (pending) return `<span class="exwrap">${inp}<button class="exbtn ok" data-act="loan-lock" data-id="${loan.id}|${r.date}" title="Confirm this month">✓</button><button class="exbtn no" data-act="loan-skip" data-id="${loan.id}|${r.date}" title="No extra this month">✕</button></span>`;
    if (r.future && locked) return `<span class="exwrap">${inp}<button class="exbtn rev" data-act="loan-unlock" data-id="${loan.id}|${r.date}" title="Back to the scenario">↺</button></span>`;
    return inp;
  };
  const schRow = (r) => `<div class="loan-row${r.future ? '' : ' past'}${(r.future && loan.extras[r.date] != null) ? ' locked' : ''}">
      <span class="d">${moYr(r.date)}</span><span class="p">${money(r.payment)}</span>
      <span class="x">${exCell(r)}</span>
      <span class="bb">${money(r.balance)}</span></div>`;
  const pastWrap = pastRows.length ? `<details class="loan-pastwrap"><summary>${icon('updown')}Show ${pastRows.length} earlier payment${pastRows.length === 1 ? '' : 's'}</summary>${pastRows.map(schRow).join('')}</details>` : '';
  const schRows = pastWrap + futRows.map(schRow).join('');
  const savedBox = extra > 0 && st.monthsSaved > 0
    ? `<div class="savebox"><div><span>Interest saved</span><b class="goodtext">${money(st.interestSaved)}</b></div><div><span>Sooner</span><b>${st.monthsSaved} pmt${st.monthsSaved === 1 ? '' : 's'}</b></div><div><span>vs. minimum</span><b>${moYr(st.basePayoff)}</b></div></div>`
    : st.basePayoff
      ? `<div class="du-note">Minimum pace · debt-free ${moYr(st.basePayoff)} · ${money(st.baseInterest)} interest</div>`
      : `<div class="du-note bad">This payment doesn't cover the interest, so the balance never clears. Raise it to get a payoff date.</div>`;

  return `<div class="card loan open">${head}
    <div class="loan-body">
      <div class="loan-stats">
        <div><span>Balance</span><b>${money(st.balance)}</b></div>
        <div><span>Rate</span><b>${(loan.rate * 100).toFixed(2)}%</b></div>
        <div><span>Payment</span><b>${money(loan.payment)}</b></div>
      </div>
      <div class="finfield"><label>Extra per month</label>
        <span class="finwrap"><input class="fin-num" type="text" inputmode="decimal" placeholder="0" value="${fmtNum(extra || '')}" data-loanextra="${loan.id}">${extra > 0 ? `<button class="cellx" data-act="loan-extra-reset" data-id="${loan.id}" title="Clear">✕</button>` : ''}</span></div>
      ${savedBox}
      <div class="loan-summary">
        <div><span>Debt-free</span><b class="${st.payoff ? '' : 'negtext nowrap-no'}">${moYr(st.payoff)}</b></div>
        <div><span>Payments left</span><b>${st.months}</b></div>
        <div><span>Interest left</span><b>${money(st.interestRemaining)}</b></div>
      </div>
      <div class="loan-schhdr">Schedule</div>
      <div class="loan-sch">
        <div class="loan-row head"><span class="d">Due${st.rows.length ? ' · ' + ordinal(+st.rows[0].date.slice(8)) : ''}</span><span class="p">Payment</span><span class="x">Extra</span><span class="bb">Balance</span></div>
        ${schRows}
      </div>
      ${moreFut > 0 && st.payoff ? `<p class="note">+ ${moreFut} more payment${moreFut === 1 ? '' : 's'} through ${moYr(st.payoff)}.</p>` : ''}
      <div class="finfield" style="margin-top:12px"><label>Balance correction</label>
        <input class="fin-num" type="text" inputmode="decimal" value="${fmtNum(round(st.balance))}" data-loanbal="${loan.id}"></div>
      <button class="btn block danger" data-act="loan-delete" data-id="${loan.id}" style="margin-top:6px">${icon('trash')}Delete this loan</button>
    </div></div>`;
}

function financeInvest(now) {
  const iv = S().finance.invest, res = investFV(iv.monthly, iv.years, iv.rate);
  const presets = [['401(k)', 0.07], ['Roth IRA', 0.07], ['HYSA', 0.04]];
  const chips = presets.map(([n, r]) => `<button class="chip ${Math.abs((iv.rate || 0) - r) < 1e-9 ? 'on' : ''}" data-act="inv-preset" data-id="${r}">${n} · ${(r * 100).toFixed(0)}%</button>`).join('');
  return `<h2>Invest instead?</h2>
    <div class="card">
      <div class="chips" style="margin:0 -18px 10px;padding-inline:18px">${chips}</div>
      <div class="finfield"><label>Monthly contribution</label><input class="fin-num" type="text" inputmode="decimal" value="${fmtNum(iv.monthly)}" data-inv="monthly"></div>
      <div class="finrow2">
        <div class="finfield"><label>Years</label><input class="fin-num" type="text" inputmode="decimal" value="${fmtNum(iv.years)}" data-inv="years"></div>
        <div class="finfield"><label>Return %</label><input class="fin-num" type="text" inputmode="decimal" value="${fmtNum(round(iv.rate * 100))}" data-inv="rate"></div>
      </div>
      <div class="invout">
        <div class="big${fit(money(res.fv))}">${money(res.fv)}</div>
        <div class="note">after ${iv.years} year${iv.years === 1 ? '' : 's'} · ${money(res.contributed)} in · <span class="goodtext">${money(res.growth)} growth</span></div>
      </div>
    </div>`;
}

function activityList() {
  let list = (ui.all ? [...store.txs] : monthTxs()).sort(sortByDate);
  if (ui.filter === 'income') list = list.filter((t) => t.type === 'income');
  else if (ui.filter === 'transfer') list = list.filter((t) => t.type === 'transfer');
  else if (ui.filter !== 'all') list = list.filter((t) => t.type === 'expense' && t.category === ui.filter);
  const q = ui.q.trim().toLowerCase();
  if (q) list = list.filter((t) => (t.note + ' ' + (cat(t.category)?.name || t.category)).toLowerCase().includes(q) || String(t.amount).includes(q));
  const spent = round(list.filter((t) => t.type === 'expense').reduce((a, t) => a + txNet(t), 0));
  if (!list.length) return `<div class="card empty">${icon('receipt', 'lg')}<div>${ui.q ? 'No purchases match that search.' : 'Nothing logged in this period yet.'}</div></div>`;
  // A statement is paged. Rendering three years of rows at once cost most of a
  // second on a tap, and it only gets worse — so the list stops at a limit and
  // offers the rest, cutting on a day boundary so a day is never half shown.
  const shown = list.slice(0, ui.actLimit);
  const groups = [];
  for (const t of shown) {
    const g = groups[groups.length - 1];
    if (g && g.date === t.date) g.txs.push(t); else groups.push({ date: t.date, txs: [t] });
  }
  if (groups.length > 1 && list.length > shown.length && list[shown.length].date === groups[groups.length - 1].date) {
    groups.pop();   // the last day is incomplete; show it whole on the next page
  }
  const drawn = groups.reduce((a, g) => a + g.txs.length, 0);
  const left = list.length - drawn;
  const body = groups.map((g) => {
    const tot = round(g.txs.filter((t) => t.type === 'expense').reduce((a, t) => a + txNet(t), 0));
    return `<div class="daygrp"><div class="dayhead"><span>${esc(dayHead(g.date))}</span>${
      tot > 0 ? `<b>${money(tot)}</b>` : ''}</div>${g.txs.map((t) => txRow(t, true)).join('')}</div>`;
  }).join('');
  return `<p class="note">${list.length} item${list.length > 1 ? 's' : ''} · ${money(spent)}</p>
    <div class="card" style="padding:2px 18px 6px">${body}</div>
    ${left > 0 ? `<button class="btn block" data-act="act-more">${icon('down')}Show more · ${left} left</button>` : ''}`;
}

// "Today" and "Yesterday" are what you actually look for; everything older is
// dated, with a weekday because a statement without one is hard to place.
function dayHead(ymdStr) {
  if (ymdStr === today()) return 'Today';
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (ymdStr === ymd(y)) return 'Yesterday';
  const d = parseYmd(ymdStr);
  return d.toLocaleDateString('en-US', d.getFullYear() === new Date().getFullYear()
    ? { weekday: 'short', month: 'short', day: 'numeric' }
    : { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

// The activity log, folded into the Home tab (search + filters + full list).
function activityBlock() {
  // Before anything is logged, the search box and nine filter chips were just
  // furniture stacked on top of "Nothing here."
  if (!store.txs.length) return `<div class="acthead"><h2>Activity</h2></div><div id="actlist">${activityList()}</div>`;
  const opts = [['all', '', 'All'], ...S().categories.map((c) => [c.id, glyph(c), c.name]), ['income', icon('moneyIn'), 'Income'], ['transfer', icon('landmark'), 'Bills / Savings / Card']];
  const chips = opts.map(([id, g, l]) => `<button class="chip ${ui.filter === id ? 'on' : ''}" data-act="filter" data-id="${esc(id)}">${g}${esc(l)}</button>`).join('');
  // Nine chips over four rows sat on Home whether or not anything was being
  // filtered. Closed, the row is one line that still names the active filter,
  // so nothing is hidden — just folded. It remembers whether you left it open.
  const on = ui.filter !== 'all';
  const act = opts.find(([id]) => id === ui.filter) || opts[0];
  return `<div class="acthead"><h2>Activity</h2>${ui.all ? '<span class="muted">Whole history</span>' : ''}</div>
    <div class="searchrow"><span class="srch">${icon('search')}<input id="q" class="sheet-input" type="search" placeholder="Search" value="${esc(ui.q)}" aria-label="Search purchases" autocomplete="off"></span>
    <button class="chip" data-act="trends">${icon('trend')}Trends</button>
    <button class="chip ${ui.all ? 'on' : ''}" data-act="all">All</button></div>
    <details class="filterbox${on ? ' on' : ''}" ${openAttr('act-filter')}>
      <summary><span class="fb-t">${icon('sliders')}${on ? `Filter · ${esc(act[2])}` : 'Filter'}</span><span class="chev">${icon('right')}</span></summary>
      <div class="chips">${chips}</div></details>
    <div id="actlist">${activityList()}</div>`;
}

function settings() {
  const s = S(), sw = standardWeek(s);
  const poolBase = round(s.weeklyPay - sw.bills - sw.groceries - s.weeklyBudget);
  const syncText = { local: 'Saved on this device only', connecting: 'Connecting…', synced: 'Synced to the cloud ✓', error: 'Not syncing' }[store.sync];
  return `${header('Settings', false)}
    <h2>Weekly plan</h2><div class="card planner">
      <div class="field"><label>Weekly pay<br><span class="muted" style="font-size:.8rem">= ${money(monthlyIncome(s))} a month</span></label><input type="text" inputmode="decimal" value="${fmtNum(s.weeklyPay)}" data-set="weeklyPay"></div>
      <div class="prow"><span>− Bills account <span class="muted">(total ÷ 4)</span></span><b>${money(sw.bills)}</b></div>
      <div class="prow"><span>− Groceries <span class="muted">(budget ÷ 4)</span></span><b>${money(sw.groceries)}</b></div>
      <div class="field"><label>− Everyday spending</label><input type="text" inputmode="decimal" value="${fmtNum(s.weeklyBudget)}" data-set="weeklyBudget"></div>
      <div class="prow total"><span>Leftover to divide</span><b id="pool" class="${poolBase < 0 ? 'negtext' : ''}">${money(poolBase)}</b></div>
      <div class="splitrow"><div class="splitlabel"><span>${icon('coins')}Savings</span><b id="sav-amt">${money(sw.savings)}</b></div>
        <input type="range" id="sav-slider" min="0" max="${Math.max(5, Math.ceil(poolBase))}" step="5" value="${sw.savings}"></div>
      <div class="prow"><span>${icon('card')}Extra spending <span class="muted">(auto)</span></span><b id="extra-amt" class="${sw.extra < 0 ? 'negtext' : ''}">${money(sw.extra)}</b></div>
      ${poolBase < 0 ? `<div class="err">Your pay doesn't cover bills + groceries + everyday spending — nothing left to save.</div>` : ''}
      <div class="note">Sets your standard week.</div></div>
    <h2>Week</h2><div class="card">
      <div class="field"><label>Week starts on<br><span class="muted" style="font-size:.8rem">When the weekly budget resets</span></label>
        <select data-set="weekStartDay">${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => `<option value="${i}" ${(+s.weekStartDay) === i ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
      <div class="field"><label>Row icons<br><span class="muted" style="font-size:.8rem">Drawn symbols, or the emoji each category was given</span></label>
        <select data-set="iconStyle">
          <option value="symbol" ${s.iconStyle !== 'emoji' ? 'selected' : ''}>Symbols</option>
          <option value="emoji" ${s.iconStyle === 'emoji' ? 'selected' : ''}>Emoji</option></select></div>
      </div>
    <h2>Category budgets (monthly)</h2><div class="card">${s.categories.map((c, i) => {
      const avgRow = c.id === 'gas' ? `<label class="muted avgline" style="flex-basis:100%;font-size:.8rem;padding-left:46px"><input type="checkbox" ${c.useAvg ? 'checked' : ''} data-catavg="${i}"> use 12-month average${c.useAvg ? ` (${money(categoryAvg(store.txs, c.id))}) <button class="link" data-act="catavg-view" data-id="${esc(c.id)}">see breakdown ›</button>` : ''}</label>` : '';
      return `<div class="field weekly"><span class="emoji sm">${glyph(c)}</span><label>${esc(c.name)}</label>
        <input type="text" inputmode="decimal" value="${fmtNum(c.useAvg ? categoryAvg(store.txs, c.id) : c.budget)}" ${c.useAvg ? 'disabled title="Using 12-month average"' : ''} data-cat="${i}" data-field="budget">
        <button class="x" data-act="delcat" data-i="${i}" aria-label="Delete">${icon('close')}</button>
        <label class="muted" style="flex-basis:100%;font-size:.8rem;padding-left:46px"><input type="checkbox" ${c.weekly ? 'checked' : ''} data-cat="${i}" data-field="weekly"> counts toward weekly everyday budget</label>
        ${avgRow}</div>`;
    }).join('')}
      <button class="btn block" data-act="addcat">+ Add category</button></div>
    <h2>Bills &amp; due days</h2><div class="card">
      <div class="field bill-head billrow"><span style="flex:1">Bill</span><span class="bill-amt-h">Amount</span><span class="bill-day-h">Day</span><span style="width:64px"></span></div>
      ${s.bills.map((b, i) => `
      <div class="field billrow"><input class="name" type="text" value="${esc(b.name)}" data-bill="${i}" data-field="name">
        <input type="text" inputmode="decimal" value="${fmtNum(b.useAvg ? billAmount(b) : b.amount)}" ${b.useAvg ? 'disabled title="Using 12-month average"' : ''} data-bill="${i}" data-field="amount" class="bill-amt">
        <input type="number" inputmode="numeric" min="1" max="31" value="${b.day}" data-bill="${i}" data-field="day" class="bill-day">
        <button class="btn mini ${b.useAvg ? 'on' : ''}" data-act="billedit" data-i="${i}" aria-label="Edit history">${icon('pencil')}</button>
        <button class="x" data-act="delbill" data-i="${i}" aria-label="Delete">${icon('close')}</button></div>`).join('')}
      <button class="btn block" data-act="addbill">+ Add bill</button>
      <div class="note">Due on the 1st · ${money(firstTotal(s))} of ${money(billsTotal(s))} total</div></div>
    <h2>Sync &amp; data</h2><div class="card"><div class="field"><label>${syncText}</label></div>
      ${store.syncError ? `<div class="err">${esc(store.syncError)}</div>` : ''}
      <button class="btn block" data-act="reimport">Re-import spreadsheet history</button></div>
    ${bankBlock()}
    `;
}

// ---------- Banking (Plaid) ----------
// Strictly opt-in. The bank.js module, the Firebase Auth SDK and Plaid Link are
// all fetched on demand, so until you tap in here the app loads and behaves
// exactly as it always has. Imports wait in a review queue: nothing reaches the
// weekly budget or the card plan until you give it a category and accept it.
let bank = null;
const bankUI = { on: false, booted: false, busy: '', user: undefined, items: [], inbox: [], pick: {}, billq: [], billpick: {}, err: '', progress: [], arrived: 0 };

// What each linked bank is called, card first — that's the order they're asked
// in, so the list reads top to bottom as it works.
function syncQueue() {
  return bankUI.items.slice()
    .map((it) => ({
      itemId: it.itemId,
      card: Object.values(it.roles || {}).includes('card'),
      name: (it.accounts || []).map((a) => a.name).join(', ') || 'Bank',
    }))
    .sort((a, b) => (a.card ? 0 : 1) - (b.card ? 0 : 1));
}

// Re-draw whatever is on screen that shows progress.
function progressTick() {
  render();          // Home carries the same strip, so a quiet sync is still visible
  if (pendingOpen) drawPending();
}

// Ask each bank in turn so the app can name the one it's waiting on.
async function syncAll(b) {
  bankUI.progress = syncQueue().map((q) => ({ ...q, state: 'waiting', added: 0 }));
  progressTick();
  let total = 0;
  for (const step of bankUI.progress) {
    step.state = 'working';
    progressTick();
    try {
      const r = await b.syncNow(step.itemId);
      step.added = r.added || 0;
      step.state = (r.failed && r.failed.length) ? 'failed' : 'done';
      total += step.added;
      // Show what arrived from this bank before asking the next one.
      await bankLoad(false);
    } catch (e) {
      step.state = 'failed';
      step.err = (e && e.message) || String(e);
    }
    progressTick();
  }
  setTimeout(() => { bankUI.progress = []; progressTick(); }, 2500);
  return total;
}

// The strip that shows it working, used on the loose-logs sheet and in Settings.
function progressHTML() {
  if (!bankUI.progress.length) return '';
  const mark = { waiting: '<span class="pdot"></span>', working: '<span class="spin"></span>',
                 done: `<span class="pok">${icon('check')}</span>`, failed: '<span class="pbad">!</span>' };
  return `<div class="syncbox">${bankUI.progress.map((p) => `<div class="syncrow">
    ${mark[p.state]}<span class="sr-n">${esc(p.name)}</span>
    <span class="sr-s">${p.state === 'working' ? 'checking…'
      : p.state === 'waiting' ? 'queued'
      : p.state === 'failed' ? (p.err ? 'failed' : 'failed')
      : p.added ? `${p.added} new` : 'up to date'}</span></div>`).join('')}</div>`;
}
const SYNC_EVERY = 45 * 1000;   // every open; the guard is only against a reload loop

// Once a bank is linked this runs by itself: the panel is already open and new
// activity is pulled in the background. Kicked off from render() so it waits for
// settings to arrive from the cloud, and never blocks the first paint.
async function bankAuto() {
  try {
    await bankLoad(true);
    if (!bankUI.user || !bankUI.items.length) return render();
    if (Date.now() - (+S().bankSyncAt || 0) < SYNC_EVERY) return render();
    bankUI.busy = 'sync';
    const b = await bankMod();
    const added = await syncAll(b);
    S().bankSyncAt = Date.now(); saveSettings();
    if (added) toast(`${added} new from your bank`);
    // Anything the check turned up is worth opening for, even though the
    // first-open prompt has already been and gone by now.
    if (bankUI.arrived > 0 && $('#sheet').hidden) { pendingPromptShown = true; openPending(); }
  } catch (e) {
    // Never let a banking problem disturb the rest of the app.
    bankUI.err = (e && e.message) || String(e);
  }
  render();
}
const bankMod = async () => (bank ||= await import('./bank.js?v=149'));

async function bankRun(key, fn) {
  bankUI.busy = key; bankUI.err = ''; render();
  try { await fn(); } catch (e) { bankUI.err = (e && e.message) || String(e); }
  bankUI.busy = ''; render();
  if (bankUI.err) toast(bankUI.err);
}

// Re-reads everything: who you are, what's linked, what's waiting.
async function bankLoad(resume) {
  const b = await bankMod();
  if (resume) { const u = await b.resumeSignIn(); if (u) toast('Signed in'); }
  bankUI.user = await b.user();
  if (!bankUI.user) { bankUI.items = []; bankUI.inbox = []; return; }
  if (resume) {
    const r = await b.resumeOAuth();
    if (r && r.linked) { const n = (r.linked.accounts || []).length; toast(`Linked ${n} account${n === 1 ? '' : 's'}`); }
  }
  b.preload();   // have Link's script ready before the tap, not after
  const [res, box] = await Promise.all([b.listItems(), b.inbox()]);
  bankUI.items = res.items || [];
  if (bankUI.items.length && !S().bankOn) { S().bankOn = true; saveSettings(); }

  // Banks linked before webhooks existed need pointing at it once. New ones are
  // already pointed there by the link token.
  if (bankUI.items.length && !S().webhooksAt) {
    try {
      const r = await b.registerWebhooks();
      S().webhooksAt = Date.now(); saveSettings(false);
      if (r.registered) console.log('webhooks registered for', r.registered, 'bank(s)');
    } catch (e) { console.warn('webhook registration failed', e); }
  }

  // Card charges become loose logs by themselves — you turn each one into a real
  // transaction when you're ready, and nothing counts until you do. A refund or a
  // card payment isn't a purchase, so it goes to the review queue instead.
  const box2 = await autoFile(b, box);
  const map = S().txMatch || {};
  const known = (it) => !!map[billKey(it.note)] || looksLikeIncome(it);
  // A card-routed account sends its purchases to loose logs; anything with a
  // standing rule, and anything Plaid itself calls income, is handled instead.
  const loose = box2.filter((it) => it.route === 'card' && (it.type === 'expense' || known(it)));
  const billsIn = box2.filter((it) => it.route === 'bills' && it.type === 'expense');
  bankUI.arrived = 0;
  bankUI.inbox = box2.filter((it) => it.route !== 'bills'
    && !(it.route === 'card' && (it.type === 'expense' || known(it))));
  if (loose.length) bankUI.arrived = (await adoptCardCharges(b, loose)) || 0;
  bankUI.billq = billsIn.length ? await adoptBillCharges(b, billsIn) : [];
  bankUI.billq.forEach((it) => {
    const k = billKey(it.note) || it.id;
    if (bankUI.billpick[k] === undefined) bankUI.billpick[k] = guessBill(it.note);
  });
  bankBalanceSync();

  bankUI.inbox.forEach((it) => {
    if (bankUI.pick[it.id] !== undefined) return;
    const g = b.suggest(it, S().categories);
    bankUI.pick[it.id] = g === 'income' ? 'i' : g === 'bills' ? 't:bills' : g ? 'e:' + g : '';
  });
}

/**
 * A standing rule for one merchant, learned the first time you file it.
 *   'i'        paycheque or other money in
 *   't:<id>'   a transfer: bills, savings, card
 *   '__skip'   never worth recording
 * Purchases deliberately never make a rule — those are yours to categorise.
 */
function applyTxRule(rule, it) {
  if (!rule || rule === '__skip') return false;
  const base = { amount: it.amount, date: it.date, note: it.note || '' };
  if (rule === 'i') { addTx({ ...base, type: 'income', category: 'income', src: 'bank' }); return true; }
  if (rule.startsWith('t:')) { addTx({ ...base, type: 'transfer', category: rule.slice(2), src: 'bank' }); return true; }
  if (rule.startsWith('e:')) { addTx({ ...base, type: 'expense', category: rule.slice(2), pay: it.pay || 'credit', src: 'bank' }); return true; }
  return false;
}

// A paycheque looks like a paycheque. Money arriving that Plaid itself calls
// income needs no rule to be recognised.
const sameMoney = (a, b) => Math.abs((+a || 0) - (+b || 0)) < 0.01;
const nearDate = (a, b, days) => Math.abs(parseYmd(a) - parseYmd(b)) <= days * 86400000;

// Did you already log this yourself, before the bank caught up? Same money,
// within a few days, and going the same way. A transfer can match either
// direction, since one movement shows up as out of one account and into another.
function matchExisting(it, used) {
  return store.txs.find((t) => {
    if (t.plaidId || used.has(t.id)) return false;
    if (!sameMoney(t.amount, it.amount) || !nearDate(t.date, it.date, 4)) return false;
    if (t.type === 'transfer') return true;
    return (t.type === 'income') === (it.type === 'income');
  });
}

/**
 * Handles what the app can work out for itself, before anything reaches a queue.
 *
 * Money ARRIVING is the clearest signal there is: onto the card it's a payment,
 * into the bills account it's a bills transfer. The matching withdrawal is
 * dropped with it, so one movement between two of your own accounts is recorded
 * once rather than twice.
 *
 * Returns what's left for the normal routing.
 */
async function autoFile(b, box) {
  const used = new Set(), handled = [], rest = [];

  for (const it of box) {
    const hit = matchExisting(it, used);
    if (hit) {
      used.add(hit.id);
      updateTx(hit.id, { plaidId: it.plaidId || it.id });
      handled.push(it);
    } else rest.push(it);
  }
  const alreadyLogged = handled.length;

  const arrivals = [], others = [];
  for (const it of rest) {
    if (it.type !== 'income') { others.push(it); continue; }
    if (it.pay === 'credit') arrivals.push({ it, cat: 'card' });
    else if (it.route === 'bills') arrivals.push({ it, cat: 'bills' });
    else others.push(it);
  }

  let filed = 0;
  for (const a of arrivals) {
    addTx({ type: 'transfer', category: a.cat, amount: a.it.amount, date: a.it.date, note: a.it.note || '', src: 'bank' });
    handled.push(a.it);
    filed++;
    const i = others.findIndex((o) => o.type === 'expense' && sameMoney(o.amount, a.it.amount) && nearDate(o.date, a.it.date, 3));
    if (i >= 0) handled.push(others.splice(i, 1)[0]);
  }

  if (handled.length) await Promise.all(handled.map((it) => b.dropInbox(it.id).catch(() => {})));
  if (alreadyLogged) toast(`${alreadyLogged} already logged by you`);
  if (filed) toast(`${filed} transfer${filed === 1 ? '' : 's'} recognised`);
  return others;
}

const payerKeys = () => (S().incomePayers || []).map(billKey).filter(Boolean);
const fromPayer = (note) => { const k = billKey(note); return !!k && payerKeys().some((p) => k.includes(p) || p.includes(k)); };

// Money in that Plaid calls income, or that comes from somewhere you've said
// pays you. The payer match is a contains, since a deposit's description
// carries batch numbers and dates that change every time.
const looksLikeIncome = (it) => it.type === 'income'
  && (['INCOME', 'TRANSFER_IN'].includes(String(it.plaidCategory || '')) || fromPayer(it.note));

// srcId keeps a charge from arriving twice if a sync overlaps.
async function adoptCardCharges(b, loose) {
  const have = new Set((S().pending || []).map((p) => p.srcId).filter(Boolean));
  const fresh = loose.filter((it) => !have.has(it.id));
  const map = S().txMatch || {};

  // Anything with a standing rule is filed now; the rest become loose logs.
  const add = [];
  let filed = 0;
  for (const it of fresh) {
    const rule = map[billKey(it.note)] || (fromPayer(it.note) && it.type === 'income' ? 'i' : null)
      || (looksLikeIncome(it) ? 'i' : null);
    if (!rule) { add.push(it); continue; }
    if (applyTxRule(rule, it)) filed++;
  }
  if (add.length) {
    S().pending = [...(S().pending || []), ...add.map((it) => ({
      id: uid(), srcId: it.id, amount: it.amount, date: it.date, note: it.note || '',
      at: Date.now(), source: 'plaid', account: it.account || null, pend: !!it.pending
    }))];
  }
  if (add.length || filed) saveSettings();
  if (filed) toast(`Filed ${filed} by rule`);
  // Clear them from the inbox either way, so a retry can't duplicate them.
  await Promise.all(loose.map((it) => b.dropInbox(it.id).catch(() => {})));
  if (add.length) toast(`${add.length} card charge${add.length === 1 ? '' : 's'} to finish`);
  return add.length;
}

/**
 * What the bank would call this account's balance.
 *
 * Pending cuts both ways: a pending charge on a card ADDS to what you owe, a
 * pending debit on a checking account TAKES AWAY from what you have. Treating
 * them the same puts a chequing balance out by double the pending.
 */
function bankBalance(v, role) {
  const cur = +v.current || 0, pend = +v.pending || 0;
  if (role === 'card' || v.type === 'credit') return round(cur + pend);
  // Depository: the bank's own headline figure already nets pending off.
  if (typeof v.available === 'number') return round(v.available);
  return round(cur - pend);
}

// Mirrors what the banks actually say: the bills balance stands in for typing it
// by hand, and the card balance is kept beside the log so the two can be compared
// rather than silently overwriting what you've recorded.
function bankBalanceSync() {
  // The ROLE says where an account's transactions go. The TYPE says what the
  // account is. A chequing account routed to loose logs is still chequing, and
  // its balance has no business being added to what you owe on a card.
  let bills = null, spend = null, spendName = null;
  let card = null, cardPend = null, cardName = null;
  bankUI.items.forEach((it) => Object.entries(it.roles || {}).forEach(([acct, role]) => {
    const v = (it.balances || {})[acct];
    if (!v || typeof v.current !== 'number' || role === 'off') return;
    if (v.type === 'credit') {
      card = round((card || 0) + (+v.current || 0));
      cardPend = round((cardPend || 0) + (+v.pending || 0));
      cardName = v.name || cardName;
    } else if (role === 'bills') {
      bills = round((bills || 0) + bankBalance(v, role));
    } else {
      // Everything else you spend out of: the day-to-day account.
      spend = round((spend || 0) + bankBalance(v, role));
      spendName = v.name || spendName;
    }
  }));
  let dirty = false;
  if (bills != null && (S().billsAcct || {}).bal !== bills) { S().billsAcct = { bal: bills, asOf: today() }; dirty = true; }
  const sa = S().spendAcct || {};
  if (spend != null && sa.bal !== spend) { S().spendAcct = { bal: spend, name: spendName, asOf: today() }; dirty = true; }
  const pb = S().cc.plaidBal || {};
  if (card != null && (pb.amount !== card || pb.pending !== (cardPend || 0))) {
    S().cc = { ...S().cc, plaidBal: { amount: card, pending: cardPend || 0, asOf: today(), name: cardName } };
    dirty = true;
  }
  if (dirty) saveSettings();
}

// What the card should read if every loose card charge were finished. Those are
// real charges the bank has already counted, so leaving them out would make the
// log look permanently behind.
function cardReconcile() {
  const s = S();
  const pb = s.cc.plaidBal;
  if (!pb || typeof pb.amount !== 'number') return null;
  // The bank's posted balance leaves pending out, while your loose logs include
  // it, so the pending total has to be added back for the two sides to mean the
  // same thing: everything charged, posted or not.
  const posted = pb.amount;
  const pend = +pb.pending || 0;
  const bank = posted;
  const computed = cardDetail(s, store.txs).computed;
  // A loose log that was already sitting there when you typed the balance was
  // already on the card, so it's inside the figure you gave — exactly the rule
  // the tracked charges follow.
  const asOf = s.cc.asOf, asOfAt = +s.cc.asOfAt || 0;
  const counts = (p) => !asOf || afterReset({ date: p.date, at: p.at, src: p.source === 'plaid' ? 'bank' : '' }, asOf, asOfAt);
  const loose = round((s.pending || []).filter((p) => p.source === 'plaid').filter(counts)
    .reduce((n, p) => n + (+p.amount || 0), 0));
  const ours = round(computed + loose);
  // What the tracked balance would become, which is the thing Match actually edits.
  const target = round(bank - loose);
  return { posted, pend, bank, asOf: pb.asOf, name: pb.name, computed, loose, ours, target, diff: round(bank - ours) };
}

const ROLE_OPTS = [
  ['card', 'Charges → loose logs'],
  ['review', 'Review queue'],
  ['bills', 'Bills → 12-month averages'],
  ['off', 'Ignore']
];

// Merchant names wobble between months ("PG&E 10/01" vs "PGE"), so match on the
// letters and digits alone.
const billKey = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 18);
function guessBill(note) {
  const k = billKey(note);
  if (!k) return '';
  const hit = S().bills.find((b) => { const bk = billKey(b.name); return bk && (k.startsWith(bk) || bk.startsWith(k)); });
  return hit ? hit.id : '';
}

// The first sync brings back every month at once, so the queue asks per
// merchant, not per payment: one answer files years of it.
function billGroups() {
  const g = new Map();
  bankUI.billq.forEach((it) => {
    const k = billKey(it.note) || it.id;
    if (!g.has(k)) g.set(k, { key: k, note: it.note || 'Payment', items: [] });
    g.get(k).items.push(it);
  });
  return [...g.values()].sort((a, b) => b.items.length - a.items.length);
}

// One month of one bill, recorded so billAmount() can average the last 12.
function applyBillHistory(billId, ym, amount) {
  const b = S().bills.find((x) => x.id === billId);
  if (!b) return false;
  b.history = Array.isArray(b.history) ? b.history : [];
  const hit = b.history.find((h) => h.month === ym);
  if (hit) hit.amount = round(amount);
  else b.history.push({ id: uid(), month: ym, amount: round(amount) });
  return true;
}

// Anything whose merchant you've already matched files itself; the rest queue up.
async function adoptBillCharges(b, items) {
  const map = S().billMatch || {};
  const left = [];
  let filed = 0;
  for (const it of items) {
    const target = map[billKey(it.note)];
    if (!target) { left.push(it); continue; }
    if (target !== '__skip' && applyBillHistory(target, it.date.slice(0, 7), it.amount)) filed++;
    await b.dropInbox(it.id).catch(() => {});
  }
  if (filed) { saveSettings(); toast(`Filed ${filed} bill payment${filed === 1 ? '' : 's'}`); }
  return left;
}

function bankBlock() {
  const b = bankUI, err = b.err ? `<div class="err">${esc(b.err)}</div>` : '';
  const off = (k) => (b.busy === k ? ' disabled style="opacity:.5"' : '');

  if (!b.on) return `<h2>Banking</h2><div class="card">
    <div class="note">Pull card and bank activity in automatically instead of typing every purchase. Imports wait in a review queue — nothing counts until you approve it.</div>
    <button class="btn block" data-act="bank-open">${icon('landmark')}Set up automatic import</button></div>`;

  const synced = +S().bankSyncAt || 0;

  if (b.user === undefined) return `<h2>Banking</h2><div class="card">${err}<div class="field"><label class="muted">Checking…</label></div></div>`;

  if (!b.user) return `<h2>Banking</h2><div class="card">${err}
    <div class="note">Banking needs a sign-in so only you can reach your accounts. Everything else keeps working signed out, exactly as it does now.</div>
    <button class="btn block primary" data-act="bank-signin"${off('signin')}>${b.busy === 'signin' ? 'Opening…' : 'Sign in with Google'}</button></div>`;

  const accts = b.items.length
    ? b.items.map((it) => `<div class="bankgrp">${(it.accounts || []).map((a) => {
        const role = (it.roles || {})[a.account_id] || 'off';
        const bal = (it.balances || {})[a.account_id];
        const hasBal = bal && typeof bal.current === 'number';
        const pend = bal && +bal.pending || 0;
        const owes = role === 'card' || (bal && bal.type === 'credit');
        const net = hasBal ? bankBalance(bal, role) : 0;
        const sum = !pend ? '' : ` ${owes ? '+' : '−'} ${money(pend)} pending`;
        return `<div class="acct">
          <div class="nm">${esc(a.name)}${a.mask ? ` ••${esc(a.mask)}` : ''}</div>
          <div class="sub">${hasBal
            ? `bank says ${money(bal.current)}${sum} = <b>${money(net)}</b>${bal.scanned === false ? ' · pending not read' : ''}`
            : 'no balance yet — tap “Check for new activity”'}</div>
          <select data-acct-role="${esc(it.itemId)}|${esc(a.account_id)}">
            ${ROLE_OPTS.map(([v, l]) => `<option value="${v}" ${role === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select></div>`;
      }).join('')}<button class="unlink" data-act="bank-unlink" data-id="${esc(it.itemId)}">Unlink this bank</button></div>`).join('')
    : '<div class="note">No banks linked yet.</div>';

  const opts = (picked) => '<option value="">Category…</option>'
    + S().categories.map((c) => `<option value="e:${esc(c.id)}" ${picked === 'e:' + c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')
    + `<option value="i" ${picked === 'i' ? 'selected' : ''}>Income</option>`
    + TRANSFERS.map((t) => `<option value="t:${esc(t.id)}" ${picked === 't:' + t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');

  const rows = b.inbox.map((it) => `<div class="qrow">
    <div class="top"><span class="nm">${esc(it.note || 'Purchase')}</span><span class="amt${it.type === 'income' ? ' in' : ''}">${it.type === 'income' ? '+' : ''}${money(it.amount)}</span></div>
    <div class="sub">${esc(tightDate(parseYmd(it.date)))}${it.account ? ' · ' + esc(it.account) : ''}${it.pending ? ' <span class="pill wait">Pending</span>' : ''}</div>
    <select data-inbox-cat="${esc(it.id)}">${opts(bankUI.pick[it.id] || '')}</select>
    <div class="acts">
      <button class="btn" data-act="inbox-accept" data-id="${esc(it.id)}"${off('row-' + it.id)}>${icon('check')}Add</button>
      <button class="btn" data-act="inbox-drop" data-id="${esc(it.id)}">Ignore</button>
    </div></div>`).join('');

  const billOpts = (picked) => '<option value="">Which bill?…</option>'
    + S().bills.map((x) => `<option value="${esc(x.id)}" ${picked === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')
    + `<option value="__skip" ${picked === '__skip' ? 'selected' : ''}>Not a bill — ignore these</option>`;

  const billRows = billGroups().map((g) => {
    const amts = g.items.map((x) => x.amount);
    const lo = Math.min(...amts), hi = Math.max(...amts);
    const span = lo === hi ? money(lo) : `${money(lo)}–${money(hi)}`;
    return `<div class="qrow">
      <div class="top"><span class="nm">${esc(g.note)}</span><span class="amt">${span}</span></div>
      <div class="sub">${g.items.length} month${g.items.length === 1 ? '' : 's'}</div>
      <select data-billq="${esc(g.key)}">${billOpts(bankUI.billpick[g.key] || '')}</select>
      <div class="acts">
        <button class="btn" data-act="billq-drop" data-id="${esc(g.key)}">Not a bill — ignore these</button>
      </div></div>`;
  }).join('');

  const payers = S().incomePayers || [];
  const payerBox = `<div class="subhead">Income from</div>
    <div class="note">Deposits from these are logged as income without asking. Matched loosely, so batch numbers and dates on the end don't matter.</div>
    ${payers.map((n, i) => `<div class="acct row"><div class="nm">${esc(n)}</div>
      <button class="btn tiny" data-act="payer-del" data-i="${i}">Remove</button></div>`).join('')
      || '<div class="note">Nobody listed — deposits will wait in the review queue.</div>'}
    <button class="btn block" data-act="payer-add">+ Add who pays you</button>`;

  const rules = Object.entries(S().txMatch || {});
  const ruleLabel = (r) => r === 'i' ? 'Income'
    : r === '__skip' ? 'Ignored'
    : r.startsWith('t:') ? ((TRANSFERS.find((x) => x.id === r.slice(2)) || {}).name || r.slice(2))
    : ((S().categories.find((c) => c.id === r.slice(2)) || {}).name || r.slice(2));
  const ruleRows = !rules.length ? '' : `<div class="subhead">Automatic rules · ${rules.length}</div>
    <div class="note">Learned when you filed one of these. Paycheques and transfers file themselves; purchases always wait for you.</div>
    ${rules.map(([k, r]) => `<div class="acct row"><div class="nm">${esc(k)}<div class="sub">${ruleLabel(r)}</div></div>
      <button class="btn tiny" data-act="rule-del" data-id="${esc(k)}">Forget</button></div>`).join('')}`;

  // The queues are what you act on, so they stay in the open; everything that
  // is set once and forgotten goes behind a summary.
  const setup = `<details class="psec" ${openAttr('bank-setup')}>
    <summary><span class="psec-t">Accounts &amp; rules</span><span class="psec-caret">${icon('right')}</span></summary>
    <div class="psec-body">
    <div class="acct row"><div class="nm">Signed in as ${esc(b.user.email || b.user.displayName || 'you')}</div>
      <button class="btn tiny" data-act="bank-signout"${off('signout')}>Sign out</button></div>
    ${accts}
    ${b.items.length && !b.items.some((it) => Object.values(it.roles || {}).includes('bills'))
      ? '<div class="note">No account is set to <b>Bills → 12-month averages</b> yet, so nothing is filling in your bills account balance or their averages.</div>' : ''}
    ${b.items.length ? '<div class="note">Set your card to <b>Charges → loose logs</b>: each one lands in the loose-logs list on Home with its price and merchant, and only counts once you finish it. Set your bills account to <b>Bills → 12-month averages</b> — those payments never count as purchases, they just fill in each bill\'s history and keep the account balance current.</div>' : ''}
    <button class="btn block" data-act="bank-connect"${off('connect')}>${b.busy === 'connect' ? 'Opening…' : '+ Connect a bank'}</button>
    ${payerBox}
    ${ruleRows}
    </div></details>`;

  return `<h2>Banking</h2><div class="card">${err}
    ${progressHTML()}
    ${synced ? `<div class="note" style="margin:0 0 10px">Imports on its own when you open the app. Last checked ${new Date(synced).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.</div>` : ''}
    <button class="btn block" data-act="bank-sync"${off('sync')}>${b.busy === 'sync' ? 'Checking…' : `${icon('refresh')}Check for new activity`}</button>
    <button class="btn block" data-act="bank-activity">${icon('search')}Browse all bank activity</button>
    ${setup}
    </div>
    ${b.inbox.length ? `<h2>To review · ${b.inbox.length}</h2><div class="card">
      <div class="note">Give each one a category to add it. Nothing here counts toward your budget yet.</div>
      ${rows}</div>` : ''}
    ${b.billq.length ? `<h2>Which bill? · ${b.billq.length}</h2><div class="card">
      <div class="note">Match a merchant once and every future month files itself. These build each bill's 12-month average — they never count as purchases.</div>
      ${billRows}</div>` : ''}`;
}

// Answering a merchant writes the rule; adoption then files every month of it,
// here and in every sync from now on.
function billqRule(key, pick) {
  bankRun('row-' + key, async () => {
    const b = await bankMod();
    S().billMatch = { ...(S().billMatch || {}), [key]: pick };
    saveSettings();
    bankUI.billq = await adoptBillCharges(b, bankUI.billq);
    delete bankUI.billpick[key];
    toast(pick === '__skip' ? 'Ignoring these from now on' : 'Matched — future months file themselves');
  });
}

// Everything the banks have, whatever its account is set to do. Read-only until
// you tap a row, which opens the normal log flow already filled in.
let activity = null;
function openActivity(days, acct, fresh) {
  activity = { days: days || 30, acct: acct || 'all', rows: null, err: '', fresh: !!fresh };
  drawActivity();
  $('#sheet').hidden = false;
  bankRun('activity', async () => {
    const b = await bankMod();
    try { activity.rows = (await b.recentActivity(activity.days, fresh)).transactions || []; }
    catch (e) { activity.err = (e && e.message) || String(e); }
    activity.fresh = false;
    drawActivity();
  });
}

function drawActivity() {
  const a = activity;
  if (!a) return;
  const pick = [7, 30, 90, 365].map((d) => `<button class="chip ${a.days === d ? 'on' : ''}" data-act="activity-days" data-id="${d}">${d === 365 ? '1 year' : d + ' days'}</button>`).join('');
  const names = [...new Set((a.rows || []).map((t) => t.account))].sort();
  const accts = names.length < 2 ? '' : `<div class="chips">${
    [['all', 'All accounts'], ...names.map((n) => [n, n])]
      .map(([v, l]) => `<button class="chip ${a.acct === v ? 'on' : ''}" data-act="activity-acct" data-id="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
  const rows = (a.rows || []).filter((t) => a.acct === 'all' || t.account === a.acct);
  const body = a.err ? `<div class="err">${esc(a.err)}</div>`
    : !a.rows ? `<div class="empty" style="padding:22px">${a.fresh ? 'Asking your bank for the latest…' : 'Loading…'}</div>`
    : !rows.length ? '<div class="empty" style="padding:22px">Nothing here in this period.</div>'
    : rows.map((t) => `<button class="actrow" data-act="activity-log" data-id="${esc(t.id)}">
        <div class="ar-b"><div class="ar-t">${esc(t.name || 'Transaction')}</div>
          <div class="ar-s">${esc(tightDate(parseYmd(t.date)))} · ${esc(t.account)}${t.pending ? ' <span class="pill wait">Pending</span>' : ''}</div></div>
        <b class="ar-a ${t.outgoing ? '' : 'in'}">${t.outgoing ? '' : '+'}${money(t.amount)}</b></button>`).join('');
  $('#sheet').innerHTML = `<div class="panel"><div class="head">
      <span style="width:40px"></span><span class="step">All bank activity</span><button data-act="sheet-close" aria-label="Close">${icon('close')}</button></div>
    <div class="chips">${pick}</div>
    ${accts}
    <p class="note" style="margin:0 0 8px">${a.rows ? `${rows.length} transaction${rows.length === 1 ? '' : 's'} · ` : ''}Tap one to log it. Looking here never changes what gets imported.</p>
    <button class="btn block" data-act="activity-fresh" style="margin:0 0 10px">${icon('refresh')}Ask the bank for the latest</button>
    ${body}</div>`;
  $('#sheet').className = 'sheet';
}

function inboxAccept(id) {
  const it = bankUI.inbox.find((x) => x.id === id);
  if (!it) return;
  const v = bankUI.pick[id];
  if (!v) return toast('Pick a category first');
  const kind = v === 'i' ? { type: 'income', category: 'income' }
    : v.startsWith('t:') ? { type: 'transfer', category: v.slice(2) }
    : { type: 'expense', category: v.slice(2) };
  bankRun('row-' + id, async () => {
    const b = await bankMod();
    addTx({ ...kind, amount: it.amount, date: it.date, note: it.note || '', pay: it.pay || 'credit' });
    await b.dropInbox(id);
    bankUI.inbox = bankUI.inbox.filter((x) => x.id !== id);
    delete bankUI.pick[id];
    toast('Added');
  });
}

// ---------- the sheet (add flow + edit) ----------
let flow = null, edit = null, billEdit = null, track = null, avgCat = null, returnPlan = null;
function closeSheet() { const el = $('#sheet'); el.hidden = true; el.className = 'sheet'; el.innerHTML = ''; flow = null; edit = null; billEdit = null; track = null; returnPlan = null; activity = null; pendingOpen = false; resetSel(); }

// ----- "track later": capture a price only, to finish with category/description later -----
const keypad = () => `<div class="pad">${['1','2','3','4','5','6','7','8','9','.','0','⌫'].map((k) => `<button data-${track ? 'track' : 'flow'}="key" data-v="${k}" ${k === '⌫' ? 'aria-label="Delete"' : ''}>${k === '⌫' ? icon('backspace') : k}</button>`).join('')}</div>`;
function addPending(amt) {
  const a = round(parseFloat(amt) || 0);
  if (!(a > 0)) return;
  S().pending = [...(S().pending || []), { id: uid(), amount: a, date: today(), at: Date.now() }];
  saveSettings();
}
function openTrack() { track = { amt: '', count: 0 }; drawTrack(); $('#sheet').hidden = false; }
function drawTrack() {
  const f = track, amtNum = parseFloat(f.amt) || 0, dis = amtNum ? '' : 'disabled';
  $('#sheet').innerHTML = `<div class="panel"><div class="head"><span style="width:40px"></span><span class="step">Track later</span><button data-track="close" aria-label="Close">${icon('close')}</button></div>
    <div class="q">Just the price</div>
    
    <div class="amount${fit(f.amt || '0')} ${amtNum ? '' : 'zero'}">$${esc(f.amt || '0')}</div>
    ${keypad()}
    <div class="twobtn"><button class="btn block" data-track="more" ${dis}>+ Add more</button><button class="btn primary block" data-track="done" ${dis}>Done</button></div>
    ${f.count ? `<p class="note" style="text-align:center;margin-bottom:0">${f.count} saved to finish later</p>` : ''}</div>`;
}
function trackClick(btn) {
  const f = track, v = btn.dataset.v;
  switch (btn.dataset.track) {
    case 'close': return closeSheet();
    case 'key':
      f.amt = typeAmount(f.amt, v);
      return refreshAmount(f.amt, '[data-track="more"],[data-track="done"]');
    case 'more': if (parseFloat(f.amt) > 0) { addPending(f.amt); f.count += 1; f.amt = ''; drawTrack(); render(); toast('Saved to finish later'); } return;
    case 'done': {
      const any = parseFloat(f.amt) > 0;
      if (any) addPending(f.amt);
      closeSheet(); render();
      if (any || f.count) toast('Saved to finish later');
      return openPending();
    }
  }
}

// ----- the list of loose logs to finish (also the first-open reminder) -----
let pendingOpen = false;
function openPending() {
  pendingOpen = true;
  drawPending();
  $('#sheet').hidden = false;
}

function drawPending() {
  const pend = (S().pending || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  const rows = !pend.length ? '' : pend.map((x) => `<div class="loose-row">
    <button class="loose" data-act="finish-item" data-id="${esc(x.id)}"><div class="emoji">${icon('clock')}</div>
      <div class="body"><div class="t">${money(x.amount)}${x.note ? ` · ${esc(x.note)}` : ''}</div><div class="s">${
        x.source === 'plaid' ? esc(x.account || 'from your bank') : 'added'
      } · ${tightDate(parseYmd(x.date))}${x.pend ? ' <span class="pill wait">Pending</span>' : ''}</div></div><span class="chev">${icon('right')}</span></button>
    ${x.source === 'plaid' && x.note
      ? `<button class="x" data-act="pending-ignore" data-id="${esc(x.id)}" title="Always ignore ${esc(x.note)}" aria-label="Always ignore">${icon('ban')}</button>`
      : '<span class="x" aria-hidden="true"></span>'}
    <button class="x" data-act="pending-del" data-id="${esc(x.id)}" aria-label="Discard">${icon('close')}</button></div>`).join('');
  $('#sheet').innerHTML = `<div class="panel"><div class="head"><span style="width:40px"></span><span class="step">Loose logs to finish</span><button data-act="sheet-close" aria-label="Later">${icon('close')}</button></div>
    ${progressHTML()}
    <p class="note" style="margin:0 0 10px">${pend.length
      ? `${pend.length} item${pend.length === 1 ? '' : 's'} to finish — tap one to give it a category.`
      : 'Nothing waiting. Card purchases land here on their own; add a price now and finish it later.'}</p>
    ${rows}
    <button class="btn block" data-act="track-later" style="margin-top:12px">+ Note a price for later</button>
    ${pend.length ? `<button class="btn block danger" data-act="pending-clear" style="margin-top:8px">${icon('trash')}Discard all ${pend.length}</button>` : ''}
    <button class="btn block" data-act="sheet-close" style="margin-top:8px">Done</button></div>`;
  $('#sheet').className = 'sheet';
}

// ----- edit a bill: fixed amount, past-month history, 12-month average -----
const monthLabelShort = (ym) => moYr(ym + '-01');
const prevYm = (ym) => { const d = parseYmd(ym + '-01'); d.setMonth(d.getMonth() - 1); return ymd(d).slice(0, 7); };
function openBillEdit(i) { billEdit = i; drawBillEdit(); $('#sheet').hidden = false; }
function drawBillEdit() {
  const b = S().bills[billEdit];
  if (!b) return closeSheet();
  const hist = (b.history || []).slice().sort((a, c) => c.month.localeCompare(a.month));
  const every = Math.max(1, Math.round(+b.everyMonths || 1));
  const avg = billAmount({ ...b, useAvg: true });
  const rows = hist.map((h) => `<div class="field">
    <input type="month" data-bh="${esc(h.id)}" data-f="month" value="${esc(h.month)}" max="${today().slice(0, 7)}">
    <input type="text" inputmode="decimal" data-bh="${esc(h.id)}" data-f="amount" value="${fmtNum(h.amount)}" style="width:100px" placeholder="0">
    <button class="x" data-act="bh-del" data-id="${esc(h.id)}" aria-label="Remove">${icon('close')}</button></div>`).join('') || '<div class="empty" style="padding:14px">No months logged yet.</div>';
  $('#sheet').innerHTML = `<div class="panel"><div class="head">
      <span style="width:40px"></span><span class="step">Edit ${esc(b.name)}</span><button data-act="bill-done" aria-label="Done">${icon('close')}</button></div>
    <label class="editlbl">Amount each time it arrives</label>
    <input class="sheet-input" type="text" inputmode="decimal" value="${fmtNum(b.amount)}" data-billfix="amount" ${b.useAvg ? 'disabled' : ''}>
    <label class="editlbl">How often it arrives</label>
    <select class="sheet-input" data-billevery>
      ${[[1, 'Every month'], [2, 'Every other month'], [3, 'Every 3 months'], [6, 'Every 6 months'], [12, 'Once a year']]
        .map(([v, l]) => `<option value="${v}" ${every === v ? 'selected' : ''}>${l}</option>`).join('')}
    </select>
    ${every > 1 ? `<div class="note" style="margin:2px 2px 10px">Budgeted at <b>${money(billAmount(b))}</b> a month — ${money(b.useAvg ? billAmount({ ...b, everyMonths: 1 }) : b.amount)} spread over ${every} months.</div>` : ''}
    <label class="paytoggle" style="display:flex;align-items:center;gap:10px;margin:12px 2px 4px"><input type="checkbox" data-billavg ${b.useAvg ? 'checked' : ''}> Use 12-month average${b.history && b.history.length ? ` <b style="margin-left:auto">${money(avg)}</b>` : ''}</label>
    <div class="note" style="margin:2px 2px 10px">${b.useAvg ? `Using the average of the last ${Math.min(Math.round(12 / every), hist.length)} statement${hist.length === 1 ? '' : 's'}${every > 1 ? ' — a year of service' : ''}.` : 'Turn on to use the average of the months below instead of the fixed amount.'}</div>
    <label class="editlbl">Past months</label>
    ${rows}
    <button class="btn block" data-act="bh-add">+ Add a month</button>
    <button class="btn primary block" data-act="bill-done">Done</button></div>`;
}

// Categories you can log into: your spending categories, then Income + money moves.
const SPECIAL_CATS = [
  { id: 'income', name: 'Income', emoji: '💰', type: 'income' },
  { id: 'bills', name: 'Bills', emoji: '🏦', type: 'transfer' },
  { id: 'savings', name: 'Savings', emoji: '🐷', type: 'transfer' },
  { id: 'card', name: 'Credit card', emoji: '💳', type: 'transfer' }
];
const logCats = () => [...S().categories.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, type: 'expense', useAvg: !!c.useAvg })), ...SPECIAL_CATS];
const logCat = (id) => logCats().find((c) => c.id === id);

// ----- add entries (category first, then amount → description; Save or Add another) -----
function openFlow(opts = {}) {
  flow = { step: opts.category ? 2 : 1, category: opts.category || null, amt: opts.amt || '', note: opts.note || '', date: opts.date || today(), pay: 'credit', count: 0, pendingId: opts.pendingId || null, amtLocked: !!opts.amtLocked, splitting: false, hasTotal: true, total: '', splits: [], parts: [], sep: null, vehicle: null };
  drawFlow(); $('#sheet').hidden = false;
}

function drawFlow() {
  const f = flow, el = $('#sheet');
  const c = f.category ? logCat(f.category) : null;
  const amtNum = parseFloat(f.amt) || 0;
  let body, title;
  if (f.step === 1) {
    title = 'Pick a category';
    body = `<div class="q">What's it for?</div>
      <div class="cats">${logCats().map((x) => `<button data-flow="cat" data-v="${esc(x.id)}"><span class="e">${glyph(x)}</span>${esc(x.name)}</button>`).join('')}</div>`;
  } else if (f.step === 2 && f.splitting) {
    // Several charges that share one description/category. Optionally they add up to a set total.
    const total = round(parseFloat(f.total) || 0);
    const allocated = round(f.splits.reduce((a, x) => a + x, 0));
    const remaining = round(total - allocated);
    const subNum = parseFloat(f.amt) || 0;
    title = 'Split into charges';
    const chips = f.splits.map((x, j) => `<button class="splitchip" data-flow="delsplit" data-i="${j}">${money(x)} <span class="x-mini">✕</span></button>`).join('');
    const addDis = (subNum > 0 && (!f.hasTotal || subNum <= remaining + 0.001)) ? '' : 'disabled';
    const nextDis = (f.splits.length && (!f.hasTotal || remaining === 0)) ? '' : 'disabled';
    const stat = f.hasTotal
      ? `<div class="splitstat"><div><span>Order total</span><b>${money(total)}</b></div><div><span>Remaining</span><b class="${remaining < 0 ? 'negtext' : remaining === 0 ? 'goodtext' : ''}">${money(remaining)}</b></div></div>`
      : `<div class="splitstat"><div><span>Charges</span><b>${f.splits.length}</b></div><div><span>So far</span><b>${money(allocated)}</b></div></div>`;
    body = `<div class="q">Split into charges</div>
      <div class="catpill"><span class="e">${glyph(c)}</span>${esc(c.name)}</div>
      ${stat}
      ${chips ? `<div class="splitchips">${chips}</div>` : `<p class="note" style="margin:2px 2px 8px">${f.hasTotal ? 'Enter each charge — they must add up to the total.' : 'Enter each charge; they all share one description & category.'}</p>`}
      <div class="amount${fit(f.amt || '0')} ${subNum ? '' : 'zero'}">$${esc(f.amt || '0')}</div>
      <div class="pad">${['1','2','3','4','5','6','7','8','9','.','0','⌫'].map((k) => `<button data-flow="key" data-v="${k}" ${k === '⌫' ? 'aria-label="Delete"' : ''}>${k === '⌫' ? icon('backspace') : k}</button>`).join('')}</div>
      <div class="twobtn"><button class="btn block" data-flow="addsplit" ${addDis}>+ Add charge</button><button class="btn primary block" data-flow="splitnext" ${nextDis}>Continue</button></div>
      <button class="btn block" data-flow="cancelsplit" style="margin-top:8px">Cancel</button>`;
  } else if (f.step === 2) {
    const isExpense = c.type === 'expense';
    title = isExpense ? 'Step 2 of 3' : 'Step 2 of 2';
    const dis = amtNum ? '' : 'disabled';
    const actions = isExpense
      ? `<button class="btn primary block" data-flow="next" ${dis}>Continue</button>
         <label class="exrow" style="justify-content:center"><input type="checkbox" id="f-splittotal" checked> First amount is the order total</label>
         <button class="btn block" data-flow="startsplit" ${dis}>${icon('split')}Split into charges (e.g. Amazon)</button>`
      : `<div class="twobtn"><button class="btn block" data-flow="again" ${dis}>+ Add another</button><button class="btn primary block" data-flow="save" ${dis}>Save</button></div>
         ${f.count ? `<p class="note" style="text-align:center;margin-bottom:0">${f.count} added under ${esc(c.name)} so far</p>` : ''}`;
    body = `<div class="q">How much?</div>
      <div class="catpill"><span class="e">${glyph(c)}</span>${esc(c.name)}${f.count ? ` · item ${f.count + 1}` : ''}</div>
      <div class="amount${fit(f.amt || '0')} ${amtNum ? '' : 'zero'}">$${esc(f.amt || '0')}</div>
      <div class="pad">${['1','2','3','4','5','6','7','8','9','.','0','⌫'].map((k) => `<button data-flow="key" data-v="${k}" ${k === '⌫' ? 'aria-label="Delete"' : ''}>${k === '⌫' ? icon('backspace') : k}</button>`).join('')}</div>
      ${actions}`;
  } else {
    title = 'Step 3 of 3';
    const isGas = c.id === 'gas';
    const ph = c.type === 'income' ? 'Paycheck, refund…' : c.type === 'transfer' ? 'Note (optional)' : 'What was it? (e.g. Wingstop)';
    const payToggle = c.type === 'expense' ? `<div class="seg paytoggle">
      <button data-flow="pay" data-v="credit" class="${f.pay !== 'cash' ? 'on' : ''}">${icon('card')}Credit card</button>
      <button data-flow="pay" data-v="cash" class="${f.pay === 'cash' ? 'on' : ''}">${icon('cash')}Debit / cash</button></div>` : '';
    const exToggle = c.type === 'expense' && c.useAvg ? `<label class="exrow"><input type="checkbox" id="f-ex" ${f.exAvg ? 'checked' : ''}> Exclude from the ${esc(c.name)} average <span class="muted">(unusual trip)</span></label>` : '';
    const shownAmt = f.splitting ? (f.hasTotal ? round(parseFloat(f.total) || 0) : round(f.splits.reduce((a, x) => a + x, 0))) : amtNum;
    const splitNote = f.splitting ? `<div class="muted">${esc(c.name)} · ${f.splits.length} charges</div>` : `<div class="muted">${esc(c.name)}</div>`;
    const single = f.pendingId || f.splitting;
    // Gas: must pick which vehicle. Truck/Car are one-tap; Other needs a typed note.
    const vehPick = isGas ? `<div class="q" style="margin-top:4px">Which vehicle?</div>
      <div class="seg paytoggle">
        <button data-flow="veh" data-v="Truck" class="${f.vehicle === 'Truck' ? 'on' : ''}">${icon('truck')}Truck</button>
        <button data-flow="veh" data-v="Car" class="${f.vehicle === 'Car' ? 'on' : ''}">${icon('car')}Car</button>
        <button data-flow="veh" data-v="Other" class="${f.vehicle === 'Other' ? 'on' : ''}">${icon('plus')}Other</button></div>` : '';
    const noteField = isGas
      ? (f.vehicle === 'Other' ? `<input class="sheet-input" id="f-note" type="text" placeholder="Which vehicle / what for?" value="${esc(f.note)}" autocomplete="off">` : '')
      : `<input class="sheet-input" id="f-note" type="text" placeholder="${ph}" value="${esc(f.note)}" autocomplete="off">`;
    const gasReady = !isGas || !!f.vehicle;
    const saveDis = gasReady ? '' : 'disabled';
    body = `<div class="q">${isGas ? 'Gas details' : 'Add a description'}</div>
      <div class="summary"><div class="emoji">${glyph(c)}</div><div><b>${money(shownAmt)}</b>${splitNote}</div></div>
      ${vehPick}
      ${noteField}
      <input class="sheet-input" id="f-date" type="date" value="${f.date}" max="${today()}">
      ${payToggle}
      ${exToggle}
      ${c.type === 'expense' && !f.splitting && f.parts.length ? `<div class="sepchips">${f.parts.map((x, j) =>
        `<button class="splitchip" data-flow="delpart" data-i="${j}">${money(x.amount)} ${esc((cat(x.category) || {}).name || '')} <span class="x-mini">✕</span></button>`).join('')}
        <div class="muted" style="font-size:.78rem;margin-top:4px">${esc(c.name)} keeps ${money(round(amtNum - f.parts.reduce((a, x) => a + x.amount, 0)))}</div></div>` : ''}
      ${c.type === 'expense' && !f.splitting ? (f.sep ? sepPanel(f.sep, 'flow', round(amtNum - f.parts.reduce((a, x) => a + x.amount, 0)))
        : `<button class="btn block" data-flow="sep">${icon('split')}Separate costs<br><span class="muted" style="font-size:.78rem">part of this was a different category</span></button>`) : ''}
      ${c.type === 'expense' && !f.splitting ? `<label class="exrow"><input type="checkbox" id="f-ret" ${f.returning ? 'checked' : ''}> A return is coming <span class="muted">(set it up after saving)</span></label>` : ''}
      ${single
        ? `<button class="btn primary block" data-flow="save" ${saveDis}>${f.splitting ? `Save ${f.splits.length} charges` : 'Save &amp; log it'}</button>`
        : `<div class="twobtn"><button class="btn block" data-flow="again" ${saveDis}>+ Add another</button><button class="btn primary block" data-flow="save" ${saveDis}>Save</button></div>
      ${f.count ? `<p class="note" style="text-align:center;margin-bottom:0">${f.count} added under ${esc(c.name)} so far</p>` : `<p class="note" style="text-align:center;margin-bottom:0">“Add another” keeps ${esc(c.name)} selected for the next item.</p>`}`}
      ${gasReady ? '' : '<p class="note" style="text-align:center;margin:6px 0 0">Pick a vehicle to save this one.</p>'}`;
  }
  el.innerHTML = `<div class="panel"><div class="head">
    ${f.step > 1 ? `<button data-flow="back" aria-label="Back">${icon('left')}</button>` : '<span style="width:40px"></span>'}
    <span class="step">${title}</span><button data-flow="close" aria-label="Close">${icon('close')}</button></div>${body}</div>`;
  if (f.step === 3) setTimeout(() => $('#f-note')?.focus(), 50);
}

// Build + save the current entry; returns the tx (for the toast).
function flowCommit() {
  const f = flow, c = logCat(f.category);
  const note = $('#f-note') ? $('#f-note').value.trim() : f.note;
  const date = $('#f-date') ? ($('#f-date').value || today()) : f.date;
  f.date = date;
  if ($('#f-ex')) f.exAvg = $('#f-ex').checked;
  const decorate = (tx) => { if (c.type === 'expense') { tx.pay = f.pay === 'cash' ? 'cash' : 'credit'; if (c.useAvg && f.exAvg) tx.exAvg = true; } return tx; };
  const mk = (amount) => decorate({ type: c.type, amount: round(amount), category: c.type === 'income' ? 'income' : c.id, note, date });
  let result;
  if (f.splitting && f.splits.length) {
    // log each charge separately so they match the credit-card statement line items
    f.splits.forEach((amt) => addTx(mk(amt)));
    result = { ...mk(f.splits.reduce((a, x) => a + x, 0)), _count: f.splits.length };
  } else if (f.parts && f.parts.length) {
    // Parts of the total that weren't this category each become their own entry,
    // and this one keeps what's left.
    const total = round(parseFloat(f.amt) || 0);
    const taken = round(f.parts.reduce((a, x) => a + x.amount, 0));
    const keep = round(total - taken);
    f.parts.forEach((x) => addTx(decorate({ type: 'expense', amount: x.amount, category: x.category, note, date })));
    result = mk(keep);
    if (keep > 0.005) addTx(result);
    result = { ...result, _parts: f.parts.length };
  } else {
    result = mk(parseFloat(f.amt));
    addTx(result);
  }
  if (f.pendingId) {
    // Filing an imported paycheque or transfer teaches the rule, so the next one
    // files itself. Purchases never do: those stay yours to categorise.
    const src = (S().pending || []).find((x) => x.id === f.pendingId);
    if (src && src.source === 'plaid' && result) {
      // It came off the card, so a balance stated that day already covers it.
      updateTx(result.id, { src: 'bank' });
      result.src = 'bank';
    }
    if (src && src.source === 'plaid' && src.note && (c.type === 'income' || c.type === 'transfer')) {
      const k = billKey(src.note);
      if (k) {
        S().txMatch = { ...(S().txMatch || {}), [k]: c.type === 'income' ? 'i' : 't:' + c.id };
        toast(`${src.note} will file itself from now on`);
      }
    }
    S().pending = (S().pending || []).filter((x) => x.id !== f.pendingId);
    saveSettings();
  }
  ui.month = date.slice(0, 7);
  if (ui.tab === 'settings') ui.tab = 'home';
  return result;
}

// Keypad helpers — update the amount in place so the panel doesn't flash on each tap.
function typeAmount(amt, v) {
  if (v === '⌫') return amt.slice(0, -1);
  if (v === '.') return amt.includes('.') ? amt : (amt || '0') + '.';
  if (amt.includes('.') && amt.split('.')[1].length >= 2) return amt;
  if (amt.replace('.', '').length >= 8) return amt;
  return amt === '0' ? v : amt + v;
}
function refreshAmount(amt, actionSelector) {
  const amtNum = parseFloat(amt) || 0;
  const el = $('.amount');
  if (el) { el.textContent = '$' + (amt || '0'); el.classList.toggle('zero', !amtNum); }
  document.querySelectorAll(actionSelector).forEach((btn) => { btn.disabled = !amtNum; btn.style.opacity = amtNum ? '' : '.4'; });
}

// Gas must have a vehicle chosen; "Other" needs a typed description.
function gasOk(f) {
  if (f.category !== 'gas') return true;
  if (!f.vehicle) { toast('Pick a vehicle for the gas'); return false; }
  if (f.vehicle === 'Other') { const n = $('#f-note') ? $('#f-note').value.trim() : (f.note || '').trim(); if (!n) { toast('Add a description for “Other”'); return false; } }
  return true;
}

function flowClick(btn) {
  const f = flow, v = btn.dataset.v;
  switch (btn.dataset.flow) {
    case 'close': return closeSheet();
    case 'cat': {
      f.category = v;
      if (f.amtLocked) {
        const c = logCat(v);
        if (c.type === 'expense') { f.step = 3; return drawFlow(); }
        const tx = flowCommit(); closeSheet(); render(); toast(savedMsg(tx)); return;  // non-expense: nothing more to enter
      }
      f.step = 2; return drawFlow();
    }
    case 'key':
      f.amt = typeAmount(f.amt, v);
      if (f.splitting) {  // live update + enable "Add charge" (capped at Remaining only when there's a total)
        const remaining = round((parseFloat(f.total) || 0) - f.splits.reduce((a, x) => a + x, 0)), sub = parseFloat(f.amt) || 0;
        const el = $('.amount'); if (el) { el.textContent = '$' + (f.amt || '0'); el.classList.toggle('zero', !sub); }
        const add = $('[data-flow="addsplit"]'); if (add) { const ok = sub > 0 && (!f.hasTotal || sub <= remaining + 0.001); add.disabled = !ok; add.style.opacity = ok ? '' : '.4'; }
        return;
      }
      return refreshAmount(f.amt, '[data-flow="next"],[data-flow="save"],[data-flow="again"],[data-flow="startsplit"]');  // live update, no panel rebuild
    case 'next': if (parseFloat(f.amt) > 0) { f.step = 3; drawFlow(); } return;
    case 'startsplit': {
      if (!(parseFloat(f.amt) > 0)) return;
      f.hasTotal = $('#f-splittotal') ? $('#f-splittotal').checked : true;
      if (f.hasTotal) { f.total = f.amt; f.splits = []; }       // first amount is the order total
      else { f.total = ''; f.splits = [round(parseFloat(f.amt))]; }  // first amount is just the first charge
      f.splitting = true; f.amt = ''; return drawFlow();
    }
    case 'addsplit': { const remaining = round((parseFloat(f.total) || 0) - f.splits.reduce((a, x) => a + x, 0)), sub = round(parseFloat(f.amt) || 0); if (sub > 0 && (!f.hasTotal || sub <= remaining + 0.001)) { f.splits.push(sub); f.amt = ''; drawFlow(); } return; }
    case 'delsplit': f.splits.splice(+btn.dataset.i, 1); return drawFlow();
    case 'splitnext': { const remaining = round((parseFloat(f.total) || 0) - f.splits.reduce((a, x) => a + x, 0)); if (f.splits.length && (!f.hasTotal || remaining === 0)) { f.step = 3; drawFlow(); } return; }
    case 'cancelsplit': f.splitting = false; f.amt = f.hasTotal ? f.total : ''; f.total = ''; f.splits = []; return drawFlow();
    case 'pay': { if ($('#f-note')) f.note = $('#f-note').value; if ($('#f-date')) f.date = $('#f-date').value || f.date; if ($('#f-ex')) f.exAvg = $('#f-ex').checked; f.pay = v; return drawFlow(); }
    case 'veh': {
      if ($('#f-note')) f.note = $('#f-note').value;
      if ($('#f-date')) f.date = $('#f-date').value || f.date;
      f.vehicle = v;
      if (v !== 'Other') f.note = v;
      else if (f.note === 'Truck' || f.note === 'Car') f.note = '';
      return drawFlow();
    }
    case 'back': f.step = (f.amtLocked && f.step === 3) ? 1 : f.step - 1; if (f.step < 1) f.step = 1; return drawFlow();
    case 'sep': f.sep = { amt: '', cat: null, not: f.category }; return drawFlow();
    case 'sep-cancel': f.sep = null; return drawFlow();
    case 'sep-cat': { const i = $('#sep-amt'); if (i) f.sep.amt = i.value; f.sep.cat = btn.dataset.v; return drawFlow(); }
    case 'sep-go': {
      const i = $('#sep-amt'); if (i) f.sep.amt = i.value;
      const amt = round(parseFloat(f.sep.amt) || 0);
      const left = round((parseFloat(f.amt) || 0) - f.parts.reduce((a, x) => a + x.amount, 0));
      if (!(amt > 0.005) || amt >= left - 0.005 || !f.sep.cat) return;
      f.parts.push({ amount: amt, category: f.sep.cat });
      f.sep = null; return drawFlow();
    }
    case 'delpart': { f.parts.splice(+btn.dataset.i, 1); return drawFlow(); }
    case 'save': {
      if (!f.splitting && !(parseFloat(f.amt) > 0)) return;
      if (!gasOk(f)) return;
      const wantReturn = !f.splitting && logCat(f.category)?.type === 'expense' && $('#f-ret') && $('#f-ret').checked;
      const tx = flowCommit();
      render(); toast(savedMsg(tx));
      if (wantReturn) return openReturnPlan(tx);   // jump straight into planning the return
      closeSheet(); return;
    }
    case 'again': { if (!(parseFloat(f.amt) > 0)) return; if (!gasOk(f)) return; const tx = flowCommit(); f.count += 1; f.amt = ''; f.note = ''; f.exAvg = false; f.vehicle = null; f.step = 2; drawFlow(); render(); toast(savedMsg(tx)); return; }
  }
}

function savedMsg(tx) {
  const ms = MS();
  if (tx._parts) return `Logged ${money(tx.amount)} ${cat(tx.category)?.name || ''} + ${tx._parts} separated`;
  if (tx._count) return `Logged ${tx._count} charges · ${money(tx.amount)} total · ${cat(tx.category)?.name || ''}`;
  if (tx.type === 'income') return `Added ${money(tx.amount)} income`;
  if (tx.type === 'transfer') return tx.category === 'bills' ? `Moved ${money(tx.amount)} to bills · ${ms.billsLeft ? money(ms.billsLeft) + ' still needed' : 'fully funded ✓'}`
    : tx.category === 'card' ? `Paid ${money(tx.amount)} on the card · ${money(cardBalance(S(), store.txs))} left` : `Saved ${money(tx.amount)}`;
  const c = cat(tx.category); let msg = `Logged ${money(tx.amount)} · ${c?.name || tx.category}`;
  if (c) { const bud = cb(c); if (bud > 0) { const left = round(bud - ms.byCat[c.id]); msg += left >= 0 ? ` · ${money(left)} left` : ` · ${money(-left)} over`; } }
  return msg;
}

// ----- edit an existing item (single form) -----
function openEdit(tx) {
  edit = { ...tx };
  drawEdit(); $('#sheet').hidden = false;
}
function syncEditInputs() {
  const a = $('#e-amt'), n = $('#e-note'), d = $('#e-date');
  if (a) edit.amount = parseNum(a.value);
  if (n) edit.note = n.value;
  if (d) edit.date = d.value || edit.date;
  const ex = $('#e-ex'); if (ex) edit.exAvg = ex.checked;
}
/**
 * "Not all of this was groceries": peel an amount off into another category.
 *
 * Inline rather than its own sheet, so nothing has to be stacked and dismissed
 * to get back to what you were doing. `sep` is {amt, cat} on whichever of the
 * flow or the edit sheet is using it.
 */
function sepPanel(sep, ns, max) {
  const amt = round(parseFloat(sep.amt) || 0);
  const ok = amt > 0.005 && amt < max - 0.005 && sep.cat;
  const picked = sep.cat ? cat(sep.cat) : null;
  return `<div class="sepbox">
    <label class="editlbl" style="margin-top:0">How much of the ${money(max)} wasn't this?</label>
    <input class="sheet-input" id="sep-amt" type="text" inputmode="decimal" value="${esc(sep.amt)}" placeholder="0" autocomplete="off">
    <label class="editlbl">What was it?</label>
    <div class="cats edit">${S().categories.filter((c) => c.id !== sep.not).map((c) =>
      `<button data-${ns}="sep-cat" data-v="${esc(c.id)}" class="${sep.cat === c.id ? 'on' : ''}"><span class="e">${glyph(c)}</span>${esc(c.name)}</button>`).join('')}</div>
    <button class="btn primary block" data-${ns}="sep-go" ${ok ? '' : 'disabled'}>${
      ok ? `Move ${money(amt)} to ${esc(picked.name)} · ${money(round(max - amt))} stays` : 'Pick an amount and a category'}</button>
    <button class="btn block" data-${ns}="sep-cancel">Cancel</button>
  </div>`;
}

function drawEdit() {
  const e = edit, el = $('#sheet');
  const items = e.type === 'transfer' ? TRANSFERS : S().categories;
  const picker = e.type === 'income' ? '' : `<label class="editlbl">${e.type === 'transfer' ? 'Destination' : 'Category'}</label>
    <div class="cats edit">${items.map((c) => `<button data-edit="cat" data-v="${esc(c.id)}" class="${e.category === c.id ? 'on' : ''}"><span class="e">${glyph(c)}</span>${esc(c.name)}</button>`).join('')}</div>`;
  el.innerHTML = `<div class="panel"><div class="head"><span style="width:40px"></span><span class="step">Edit item</span><button data-edit="close" aria-label="Close">${icon('close')}</button></div>
    <div class="seg">${[['expense', 'Purchase'], ['income', 'Income'], ['transfer', 'Transfer']].map(([v, l]) => `<button data-edit="type" data-v="${v}" class="${e.type === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <label class="editlbl">Amount</label>
    <input class="sheet-input" id="e-amt" type="text" inputmode="decimal" value="${fmtNum(e.amount)}">
    ${picker}
    <label class="editlbl">Note</label>
    <input class="sheet-input" id="e-note" type="text" value="${esc(e.note || '')}" placeholder="Note" autocomplete="off">
    <label class="editlbl">Date</label>
    <input class="sheet-input" id="e-date" type="date" value="${e.date}" max="${today()}">
    ${e.type === 'expense' ? `<label class="editlbl">Paid with</label><div class="seg paytoggle">
      <button data-edit="pay" data-v="credit" class="${(e.pay || 'credit') !== 'cash' ? 'on' : ''}">${icon('card')}Credit card</button>
      <button data-edit="pay" data-v="cash" class="${e.pay === 'cash' ? 'on' : ''}">${icon('cash')}Debit / cash</button></div>` : ''}
    ${e.type === 'expense' && cat(e.category)?.useAvg ? `<label class="exrow"><input type="checkbox" id="e-ex" ${e.exAvg ? 'checked' : ''}> Exclude from the ${esc(cat(e.category).name)} average <span class="muted">(unusual trip)</span></label>` : ''}
    ${e.sep ? sepPanel(e.sep, 'edit', round(e.amount))
      : (e.type === 'expense' ? `<button class="btn block" data-edit="sep">${icon('split')}Separate costs<br><span class="muted" style="font-size:.78rem">part of this was a different category</span></button>` : '')}
    <button class="btn primary block" data-edit="save">Save changes</button>
    ${e.type === 'expense' ? `<button class="btn block" data-edit="return">${icon('undo')}Plan a return</button>` : ''}
    <button class="btn danger block" data-edit="delete">Delete</button></div>`;
}
function editClick(btn) {
  const e = edit, v = btn.dataset.v;
  switch (btn.dataset.edit) {
    case 'close': return closeSheet();
    case 'type': syncEditInputs(); e.type = v; e.category = v === 'income' ? 'income' : v === 'transfer' ? 'bills' : (cat(e.category) ? e.category : S().categories[0].id); return drawEdit();
    case 'cat': syncEditInputs(); e.category = v; return drawEdit();
    case 'pay': syncEditInputs(); e.pay = v; return drawEdit();
    case 'return': syncEditInputs(); return openReturnPlan(e);
    case 'sep': syncEditInputs(); e.sep = { amt: '', cat: null, not: e.category }; return drawEdit();
    case 'sep-cancel': e.sep = null; return drawEdit();
    case 'sep-cat': { const i = $('#sep-amt'); if (i) e.sep.amt = i.value; e.sep.cat = v; return drawEdit(); }
    case 'sep-go': {
      const i = $('#sep-amt'); if (i) e.sep.amt = i.value;
      const amt = round(parseFloat(e.sep.amt) || 0);
      if (!(amt > 0.005) || amt >= e.amount - 0.005 || !e.sep.cat) return;
      // The part that wasn't this becomes its own entry; this one keeps the rest.
      addTx({ type: 'expense', amount: amt, category: e.sep.cat, note: (e.note || '').trim(),
              date: e.date, pay: e.pay === 'cash' ? 'cash' : 'credit', src: e.src });
      e.amount = round(e.amount - amt);
      updateTx(e.id, { amount: e.amount });
      const moved = cat(e.sep.cat);
      e.sep = null; drawEdit(); render();
      return toast(`${money(amt)} moved to ${moved ? moved.name : 'another category'}`);
    }
    case 'save': {
      syncEditInputs();
      if (!(e.amount > 0)) return toast('Enter an amount');
      const patch = { type: e.type, amount: round(e.amount), category: e.type === 'income' ? 'income' : e.category, note: (e.note || '').trim(), date: e.date };
      if (e.type === 'expense') { patch.pay = e.pay === 'cash' ? 'cash' : 'credit'; patch.exAvg = !!e.exAvg; }
      updateTx(e.id, patch);
      ui.month = e.date.slice(0, 7);
      closeSheet(); render(); toast('Changes saved');
      return;
    }
    case 'delete': return deleteEntry(e);
  }
}

// ----- plan a return (full, partial, or more) tied to a purchase -----
function openReturnPlan(tx) {
  returnPlan = { txId: tx.id || null, orig: round(tx.amount), amount: round(tx.amount), note: tx.note || '', category: tx.category, pay: tx.pay || 'credit', exBudget: !!tx.exBudget, picking: false };
  edit = null; flow = null; drawReturnPlan(); $('#sheet').hidden = false;
}
function drawReturnPlan() {
  const r = returnPlan, el = $('#sheet');
  if (r.picking) {
    // Pick a different logged purchase to return instead.
    const list = store.txs.filter((t) => t.type === 'expense').sort(sortTx).slice(0, 40);
    const rows = list.map((t) => { const c = cat(t.category); return `<button class="tx-main" data-ret="pick" data-id="${esc(t.id)}" style="width:100%">
      <div class="emoji">${glyph(c, 'receipt')}</div><div class="body"><div class="t">${esc(t.note || (c ? c.name : 'Purchase'))}</div><div class="s">${c ? esc(c.name) + ' · ' : ''}${tightDate(parseYmd(t.date))}</div></div><div class="amt">${money(t.amount)}</div></button>`; }).join('') || '<div class="empty">No purchases to choose from.</div>';
    el.innerHTML = `<div class="panel"><div class="head"><button data-ret="unpick" aria-label="Back">${icon('left')}</button><span class="step">Pick the purchase</span><button data-ret="close" aria-label="Close">${icon('close')}</button></div>
      ${rows}
      <button class="btn block" data-ret="unpick" style="margin-top:12px">← Back</button></div>`;
    return;
  }
  const c = cat(r.category), full = Math.abs(r.amount - r.orig) < 0.005;
  const what = r.note ? `“${esc(r.note)}”` : (c ? esc(c.name) : 'this purchase');
  el.innerHTML = `<div class="panel"><div class="head"><span style="width:40px"></span><span class="step">Plan a return</span><button data-ret="close" aria-label="Close">${icon('close')}</button></div>
    <p class="note" style="margin:0 0 12px">${what} · ${money(r.orig)}</p>
    <label class="editlbl">Amount to return <span class="muted">(can be more than the purchase)</span></label>
    <input class="sheet-input" id="ret-amt" type="text" inputmode="decimal" value="${fmtNum(r.amount)}">
    <div class="seg"><button data-ret="full" class="${full ? 'on' : ''}">Full · ${money(r.orig)}</button><button data-ret="partial" class="${full ? '' : 'on'}">Other amount</button></div>
    <button class="btn block" data-ret="pickstart" style="margin-top:10px">${icon('undo')}Returning something else? Pick a purchase</button>
    <button class="btn primary block" data-ret="save" style="margin-top:10px">Add to returns</button></div>`;
}
function returnClick(btn) {
  const r = returnPlan;
  switch (btn.dataset.ret) {
    case 'close': return closeSheet();
    case 'full': r.amount = r.orig; return drawReturnPlan();
    case 'partial': { const a = $('#ret-amt'); if (a) { a.focus(); a.select(); } return; }
    case 'pickstart': { r.picking = true; return drawReturnPlan(); }
    case 'unpick': { r.picking = false; return drawReturnPlan(); }
    case 'pick': {
      const t = store.txs.find((x) => x.id === btn.dataset.id);
      if (t) { r.txId = t.id; r.orig = round(t.amount); r.amount = round(t.amount); r.note = t.note || ''; r.category = t.category; r.pay = t.pay || 'credit'; r.exBudget = !!t.exBudget; }
      r.picking = false; return drawReturnPlan();
    }
    case 'save': {
      const a = $('#ret-amt'), amt = round(parseNum(a ? a.value : r.amount));
      if (!(amt > 0)) return toast('Enter an amount');
      // The offset lives on the purchase (capped at it) so it cancels that purchase
      // and nothing else; `returns` is just the reminder that it hasn't happened yet.
      if (r.txId) updateTx(r.txId, { returned: Math.min(amt, r.orig) });
      S().returns = [...(S().returns || []), { id: uid(), txId: r.txId, note: r.note, category: r.category, pay: r.pay, orig: r.orig, amount: amt, at: Date.now(), date: today() }];
      saveSettings(); closeSheet(); render(); toast('Added to returns');
      return;
    }
  }
}

// ----- the returns list: purchases you're planning to take back -----
function openReturns() {
  const rets = (S().returns || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  const total = round(rets.reduce((a, x) => a + (x.amount || 0), 0));
  const rows = rets.length ? rets.map((x) => {
    const c = cat(x.category), partial = x.amount < x.orig - 0.005;
    const label = x.note ? esc(x.note) : (c ? esc(c.name) : 'Purchase');
    return `<div class="loose-row">
      <div class="loose"><div class="emoji">${icon('undo')}</div>
        <div class="body"><div class="t">${money(x.amount)}${partial ? ` <span class="muted" style="font-weight:500">of ${money(x.orig)}</span>` : ''}</div>
          <div class="s">${label}${c ? ` · ${esc(c.name)}` : ''}${x.pay === 'cash' ? ' · debit/cash' : ' · card'} · added ${tightDate(parseYmd(x.date || today()))}</div></div></div>
      <button class="btn mini good" data-act="return-done" data-id="${esc(x.id)}" aria-label="Mark returned" title="Mark returned">${icon('check')}</button>
      <button class="x" data-act="return-del" data-id="${esc(x.id)}" aria-label="Remove">${icon('close')}</button></div>`;
  }).join('') : '<div class="empty" style="padding:14px">Nothing to return.</div>';
  $('#sheet').innerHTML = `<div class="panel"><div class="head"><span style="width:40px"></span><span class="step">Planned returns</span><button data-act="sheet-close" aria-label="Close">${icon('close')}</button></div>
    ${rets.length ? `<p class="note" style="margin:0 0 10px">${rets.length} to return · ${money(total)}</p>` : ''}
    ${rows}
    <button class="btn block" data-act="sheet-close" style="margin-top:12px">Close</button></div>`;
  $('#sheet').className = 'sheet';
  $('#sheet').hidden = false;
}

// ---------- dialogs ----------
// Adding a category, deleting a bill and the four questions it takes to add a
// loan all went through the browser's own prompt() and confirm(). Those boxes
// are the one part of a page that cannot be styled or laid out, and they
// announce that nobody designed them. Same job, in the app's own shape: one
// modal, focus moved into it, Esc cancels, Enter submits.
let dlgDone = null, dlgFields = [];
function closeDialog(value) {
  const d = $('#dialog');
  d.hidden = true; d.innerHTML = ''; dlgFields = [];
  const done = dlgDone; dlgDone = null;
  if (done) done(value);
}
function dialogSubmit() {
  const inputs = [...$('#dialog').querySelectorAll('input')];
  const out = {};
  dlgFields.forEach((f, i) => { out[f.name] = inputs[i] ? inputs[i].value : ''; });
  closeDialog(out);
}
/** fields: [{ name, label, value, placeholder, numeric }]. null on cancel. */
function dialog({ title, body = '', fields = [], cta = 'Save', cancel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    if (dlgDone) closeDialog(null);
    dlgDone = resolve; dlgFields = fields;
    const d = $('#dialog');
    d.innerHTML = `<div class="dlg-scrim" data-dlg="cancel"></div>
      <div class="dlg-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="dlg-t">${esc(title)}</div>
        ${body ? `<p class="dlg-b">${body}</p>` : ''}
        ${fields.map((f) => `<label class="dlg-f"><span>${esc(f.label)}</span>
          <input class="sheet-input" type="text" ${f.numeric ? 'inputmode="decimal"' : ''}
            value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder ?? '')}" autocomplete="off"></label>`).join('')}
        <div class="dlg-a">
          <button class="btn" data-dlg="cancel">${esc(cancel)}</button>
          <button class="btn ${danger ? 'danger solid' : 'primary'}" data-dlg="ok">${esc(cta)}</button>
        </div></div>`;
    d.hidden = false;
    setTimeout(() => { const f = d.querySelector('input') || d.querySelector('[data-dlg="ok"]'); if (f) f.focus(); }, 30);
  });
}
/** One text answer, trimmed, or null. */
async function ask(title, label, { value = '', placeholder = '', cta = 'Add', body = '' } = {}) {
  const r = await dialog({ title, body, cta, fields: [{ name: 'v', label, value, placeholder }] });
  return r ? String(r.v || '').trim() || null : null;
}
/** True or false. */
const confirmDlg = (title, body, { cta = 'Delete', danger = true } = {}) =>
  dialog({ title, body, cta, danger, fields: [] }).then(Boolean);

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-dlg]');
  if (!b) return;
  if (b.dataset.dlg === 'ok') return dialogSubmit();
  return closeDialog(null);
});
document.addEventListener('keydown', (e) => {
  if ($('#dialog').hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); closeDialog(null); }
  else if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); dialogSubmit(); }
});

// Everything that used to be a chain of prompt() boxes.
async function addLoan() {
  const r = await dialog({ title: 'Add a loan', cta: 'Add loan', fields: [
    { name: 'name', label: 'Name', placeholder: 'e.g. Boat' },
    { name: 'bal', label: 'Current balance', numeric: true, placeholder: '0' },
    { name: 'rate', label: 'Annual interest rate %', numeric: true, placeholder: 'e.g. 5.5' },
    { name: 'payment', label: 'Monthly payment', numeric: true, placeholder: '0' },
  ] });
  if (!r || !r.name.trim()) return;
  S().finance.loans.push({ id: uid(), name: r.name.trim(), lender: '', emoji: '',
    principal: round(Math.max(0, parseNum(r.bal))), rate: Math.max(0, parseNum(r.rate)) / 100,
    payment: round(Math.max(0, parseNum(r.payment))), start: today(), adjust: 0, extra: 0, extras: {} });
  ui.openLoan = S().finance.loans[S().finance.loans.length - 1].id;
  saveSettings(); render();
}
async function deleteLoan(id) {
  const l = loanById(id); if (!l) return;
  if (!await confirmDlg(`Delete ${l.name}?`, 'It stops showing in Finance. Nothing you have logged changes.')) return;
  l.deleted = true; ui.openLoan = null; saveSettings(); render();
}
async function addCategory() {
  const name = await ask('New category', 'Name', { placeholder: 'e.g. Pets', cta: 'Add category' });
  if (!name) return;
  S().categories.push({ id: uid(), name, emoji: '', budget: 0, weekly: false });
  saveSettings();
}
async function deleteCategory(i) {
  const c = S().categories[i]; if (!c) return;
  if (!await confirmDlg(`Delete "${c.name}"?`, 'Purchases already filed under it are kept.')) return;
  S().categories.splice(i, 1); saveSettings();
}
async function addBill() {
  const name = await ask('New bill', 'Name', { placeholder: 'e.g. Internet', cta: 'Add bill' });
  if (!name) return;
  S().bills.push({ id: uid(), name, amount: 0, day: 1, history: [], useAvg: false });
  saveSettings();
}
async function deleteBill(i) {
  const b = S().bills[i]; if (!b) return;
  if (!await confirmDlg(`Delete "${b.name}"?`, 'Its recorded months go with it.')) return;
  S().bills.splice(i, 1); saveSettings();
}

async function deleteEntry(e) {
  const name = e.note || cat(e.category)?.name || tfer(e.category)?.name || 'this item';
  if (!await confirmDlg(`Delete "${name}"?`, `${money(e.amount)} · it comes straight back out of the totals.`)) return;
  deleteTx(e.id); closeSheet(); render(); toast('Deleted');
}
async function ignoreMerchant(it) {
  if (!await confirmDlg(`Ignore "${it.note}"?`, "Charges from it stop arriving here. You can undo it in Settings · Accounts & rules.",
    { cta: 'Ignore it' })) return;
  const k = billKey(it.note);
  if (k) S().txMatch = { ...(S().txMatch || {}), [k]: '__skip' };
  S().pending = (S().pending || []).filter((x) => x.id !== it.id);
  saveSettings(); render();
  if ((S().pending || []).length) openPending(); else closeSheet();
  toast(`Ignoring ${it.note} from now on`);
}
async function discardAllLoose() {
  const n = (S().pending || []).length;
  if (!n) return;
  if (!await confirmDlg(`Discard all ${n} loose log${n === 1 ? '' : 's'}?`,
    "They are dropped without being logged and they won't come back. Anything already in your activity stays where it is.",
    { cta: `Discard all ${n}` })) return;
  S().pending = [];
  saveSettings(); render(); closeSheet();
  toast(`Discarded ${n} loose log${n === 1 ? '' : 's'}`);
}
async function discardLoose(id) {
  if (!await confirmDlg('Discard this one?', "It is dropped without being logged, and it won't come back.", { cta: 'Discard' })) return;
  S().pending = (S().pending || []).filter((x) => x.id !== id);
  saveSettings(); render();
  if ((S().pending || []).length) openPending(); else closeSheet();
}
async function unlinkBank(id) {
  if (!await confirmDlg('Unlink this bank?', 'Nothing you have already accepted leaves your log — only the connection goes.',
    { cta: 'Unlink' })) return;
  bankRun('unlink', async () => { const b = await bankMod(); await b.unlink(id); await bankLoad(false); toast('Unlinked'); });
}
async function addPayer() {
  const n = await ask('Who pays you?', 'Name on the deposit', {
    placeholder: 'e.g. Arctic Sheet Metal', body: 'Part of the name is enough — batch numbers and dates on the end are ignored.' });
  if (!n) return;
  S().incomePayers = [...(S().incomePayers || []), n]; saveSettings();
}

function toast(msg, kind = 'ok') {
  const t = $('#toast');
  t.className = 'toast ' + kind;
  t.innerHTML = `${icon(kind === 'bad' ? 'alert' : 'check')}<span>${esc(msg)}</span>`;
  t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 3500);
}

// ----- this month, week by week -----

// Last week's over-spend that penalizes this week — review each purchase and
// forgive (ignore) the ones you don't want carried over.
function openOverage() {
  const s = S(), now = new Date(), startDay = s.weekStartDay ?? 5;
  const ws = weekStart(now, startDay);
  const prevStart = weekStart(addDays(parseYmd(ws), -1), startDay);
  const ids = s.categories.filter((c) => c.weekly).map((c) => c.id);
  const items = store.txs.filter((t) => t.type === 'expense' && ids.includes(t.category) && t.date >= prevStart && t.date < ws).sort(sortTx);
  const ws2 = weekStats(s, store.txs, now);
  const over = round(ws2.overage);     // live: reflects what's been ignored below
  const rows = items.length ? items.map((t) => {
    const c = cat(t.category);
    return `<label class="ovrow ${t.exBudget ? 'off' : ''}">
      <input type="checkbox" data-ovignore="${t.id}" ${t.exBudget ? '' : 'checked'}>
      <span class="ovbody"><span class="ov-t"><b>${money(t.amount)}</b> <span class="muted">${esc(t.note || (c ? c.name : t.category))}</span></span><span class="ov-d">${tightDate(parseYmd(t.date))}</span></span>
      <span class="ovtag">${t.exBudget ? 'ignored' : 'counts'}</span></label>`;
  }).join('') : '<div class="empty">No weekly-budget purchases last week.</div>';

  $('#sheet').innerHTML = `<div class="panel sheet-page"><div class="head">
      <button class="backbtn" data-act="sheet-close" aria-label="Back">${icon('left')}</button><span class="step">Last week's overage</span><span style="width:28px"></span></div>
    <div class="card hero" style="box-shadow:none;padding:4px 0">
      <div class="label">You went over last week by</div>
      <div class="big${fit(money(over))} ${over > 0 ? 'neg' : ''}">${money(over)}</div>
      <div class="note" style="margin:8px 0 0">${over > 0
        ? 'That comes off this week. Uncheck a purchase to forgive it — it stops counting toward last week, so it stops trimming this week.'
        : 'Nothing went over last week.'}</div></div>
    <div class="card">${rows}</div>
    ${over > 0 ? '<button class="btn block" data-act="week-reset" style="margin-top:12px">Forgive the entire overage</button>' : ''}</div>`;
  $('#sheet').className = 'sheet page';
  $('#sheet').hidden = false;
}

function openWeek() {
  const s = S(), now = new Date();
  const startDay = s.weekStartDay ?? 5;
  const ws = weekStats(s, store.txs, now);
  const ms = monthStats(s, store.txs, ui.month, now);
  const [y, m] = ui.month.split('-').map(Number);
  const monthStart = new Date(y, m - 1, 1), nextMonth = new Date(y, m, 1);

  // Build each week window overlapping this month, clipped to the month.
  const weeks = [];
  let wkStart = parseYmd(weekStart(monthStart, startDay)), n = 1;
  while (wkStart < nextMonth) {
    const wkEnd = addDays(wkStart, 7);
    const from = ymd(wkStart < monthStart ? monthStart : wkStart);
    const to = ymd(wkEnd > nextMonth ? nextMonth : wkEnd);
    // Breakdown is about spending only — leave out income, bills transfers,
    // savings transfers and card payments.
    const txsIn = store.txs.filter((t) => t.type === 'expense' && t.date >= from && t.date < to).sort(sortByDate);
    const spent = round(txsIn.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0));
    const everyday = round(txsIn.filter((t) => t.type === 'expense' && ws.ids.includes(t.category)).reduce((a, t) => a + t.amount, 0));
    weeks.push({ n, startYmd: ymd(wkStart), from, to, spent, everyday, txsIn, isNow: ymd(wkStart) === ws.start });
    wkStart = wkEnd; n++;
  }

  const weekRows = weeks.map((w) => {
    const rng = `${tightDate(parseYmd(w.from))} – ${tightDate(addDays(parseYmd(w.to), -1))}`;
    const body = w.txsIn.length ? w.txsIn.map((t) => txRow(t)).join('') : '<div class="empty">Nothing this week.</div>';
    return `<details class="wk-week"${w.isNow ? ' open' : ''}><summary>
      <span class="wk-left"><span class="wk-n">Week ${w.n}${w.isNow ? ' · now' : ''}</span><span class="wk-range">${rng}</span></span>
      <span class="wk-amt"><b>${money(w.spent)}</b><span>${money(w.everyday)} everyday</span></span><span class="caret">${icon('right')}</span></summary>
      <div class="wk-body">${body}</div></details>`;
  }).join('');

  const catRows = s.categories.map((c) => {
    const wk = round(store.txs.filter((t) => t.type === 'expense' && t.category === c.id && t.date >= ws.start && t.date < ws.end).reduce((a, t) => a + t.amount, 0));
    return `<div class="wk-cat"><div class="emoji">${glyph(c)}</div>
      <div class="body"><span class="n">${esc(c.name)}</span>${c.weekly ? '<span class="tag">weekly</span>' : ''}</div>
      <div class="wk-nums"><div><b>${money(wk)}</b><span>week</span></div><div><b class="muted">${money(ms.byCat[c.id])}${cb(c) ? ` / ${money(cb(c))}` : ''}</b><span>month</span></div></div></div>`;
  }).join('');

  $('#sheet').innerHTML = `<div class="panel sheet-page"><div class="head">
      <button class="backbtn" data-act="sheet-close" aria-label="Back">${icon('left')}</button><span class="step">${monthShort(ui.month)} · weekly</span><span style="width:28px"></span></div>
    <div class="card hero" style="box-shadow:none;padding:4px 0">
      <div class="label">Left to spend this week</div>
      <div class="big${fit(money(ws.left))} ${ws.left < 0 ? 'neg' : ''}">${money(ws.left)}</div>
      <div class="bar ${barClass(ws.spent, ws.budget)}"><i style="width:${pct(ws.spent, ws.budget)}%"></i></div>
      <div class="note" style="margin:8px 0 0">${[`${money(ws.spent)} of ${money(ws.budget)} everyday budget`]
        .concat(ws.trimmedByCard > 0 ? [`<span class="muted">${money(ws.trimmedByCard)} of it goes to the card</span>`] : [])
        .concat(ws.carryover > 0 ? [`<span class="negtext">${money(ws.carryover)} docked for last week</span>`] : [])
        .join(' · ')}</div></div>
    <h2>Week by week</h2><div class="card" style="padding:4px 18px">${weekRows}</div>
    <h2>This week by category</h2><div class="card">${catRows}</div></div>`;
  $('#sheet').className = 'sheet page';
  $('#sheet').hidden = false;
}

// ----- the purchases behind a category's 12-month average -----
function openCatAvg(id) {
  const c = cat(id); if (!c) return;
  avgCat = id;
  const now = new Date(), cur = ymd(now).slice(0, 7);
  const gas = store.txs.filter((t) => t.type === 'expense' && t.category === id).sort(sortTx);
  // counted monthly totals (non-excluded, completed months), to find the 12 months used
  const by = {};
  gas.filter((t) => !t.exAvg && t.date.slice(0, 7) < cur).forEach((t) => { const m = t.date.slice(0, 7); by[m] = round((by[m] || 0) + t.amount); });
  const used = new Set(Object.keys(by).sort().slice(-12));
  const avg = used.size ? round([...used].reduce((a, m) => a + by[m], 0) / used.size) : 0;

  // group all gas purchases by month, newest first
  const months = [...new Set(gas.map((t) => t.date.slice(0, 7)))].sort((a, b) => b.localeCompare(a));
  const sections = months.map((m) => {
    const inAvg = used.has(m);
    const label = parseYmd(m + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const tag = inAvg ? `<span class="mtag in">in average · ${money(by[m])}</span>` : m === cur ? '<span class="mtag">this month · not counted yet</span>' : '<span class="mtag">not counted</span>';
    const rows = gas.filter((t) => t.date.slice(0, 7) === m).map((t) => `<button class="avg-tx ${t.exAvg ? 'skip' : ''}" data-act="avg-toggle" data-id="${t.id}">
      <span class="d">${parseYmd(t.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}${t.note ? ' · ' + esc(t.note) : ''}</span>
      <span class="a">${money(t.amount)} <span class="ex-tag ${t.exAvg ? 'off' : ''}">${t.exAvg ? 'excluded · include' : 'exclude'}</span></span></button>`).join('');
    return `<div class="avg-month"><div class="avg-mhead"><b>${label}</b>${tag}</div>${rows}</div>`;
  }).join('');

  // "Jul 26–Sep 26" read as two dates in July and September. Spelt out, and with
  // one year mentioned when both ends share it.
  const range = (() => {
    const ms = [...used].sort();
    if (!ms.length) return '';
    const a = ms[0], b = ms[ms.length - 1];
    if (a === b) return ` (${moYr(a + '-01')})`;
    const mon = (k) => parseYmd(k + '-01').toLocaleDateString('en-US', { month: 'short' });
    return ` from ${a.slice(0, 4) === b.slice(0, 4) ? mon(a) : moYr(a + '-01')} – ${moYr(b + '-01')}`;
  })();
  $('#sheet').innerHTML = `<div class="panel sheet-page"><div class="head">
      <button class="backbtn" data-act="sheet-close" aria-label="Back">${icon('left')}</button><span class="step">${esc(c.name)} average</span><span style="width:28px"></span></div>
    <div class="card hero" style="box-shadow:none;padding:4px 0">
      <div class="label">12-month average</div>
      <div class="big${fit(money(avg))}">${money(avg)}</div>
      <div class="note" style="margin:8px 0 0">Average of ${used.size} month${used.size === 1 ? '' : 's'}${range}. The current month and excluded trips aren't counted. <b>Tap any purchase to exclude it</b> (or add it back) — the log and your gas spending don't change, only the average.</div></div>
    ${sections || '<div class="card empty">No gas purchases logged yet.</div>'}</div>`;
  $('#sheet').className = 'sheet page';
  $('#sheet').hidden = false;
}

// ----- monthly trends -----
function openTrends() {
  const t = trends(S(), store.txs);
  const max = Math.max(1, ...t.months.map((m) => m.spent));
  const tile = (label, val) => `<div class="tile"><b>${money(val)}</b><span>${label}</span></div>`;
  const rows = t.months.map((m) => {
    const label = moYr(m.month + '-01');
    const sub = [`Saved ${money(m.savings)}`, `Income ${money(m.income)}`, `Bills ${money(m.bills)}`].concat(m.card ? [`Card ${money(m.card)}`] : []).join(' · ');
    return `<div class="tr-month"><div class="tr-top"><span>${label}</span><b>${money(m.spent)} spent</b></div>
      <div class="bar"><i style="width:${pct(m.spent, max)}%"></i></div>
      <div class="tr-sub">${sub}</div></div>`;
  }).join('');
  $('#sheet').innerHTML = `<div class="panel sheet-page"><div class="head">
    <button class="backbtn" data-act="sheet-close" aria-label="Back">${icon('left')}</button><span class="step">Monthly trends</span><span style="width:28px"></span></div>
    <p class="lead">Averages across ${t.count} month${t.count === 1 ? '' : 's'} of data.</p>
    <div class="tiles">${tile('Spent / mo', t.avg.spent)}${tile('Saved / mo', t.avg.savings)}${tile('Income / mo', t.avg.income)}</div>
    <div class="tiles" style="margin-top:8px">${tile('To bills / mo', t.avg.bills)}${tile('Card paid / mo', t.avg.card)}</div>
    <h2>By month</h2><div class="card">${rows || '<div class="empty">No data yet.</div>'}</div></div>`;
  $('#sheet').className = 'sheet page';
  $('#sheet').hidden = false;
}

// Carry the card balance across statement cycles (folds each closed cycle into
// the starting balance). Runs at startup and on interaction; cheap no-op when
// the baseline is already current.
let rolling = false;
function maybeRollCard() {
  if (rolling) return;
  const rolled = rollCardBaseline(store.settings, store.txs);
  if (rolled) { rolling = true; store.settings.cc = rolled; saveSettings(); rolling = false; }
}

// ---------- live savings slider (no full re-render while dragging) ----------
function slideSavings(val) {
  const s = S(), sw = standardWeek(s);
  const poolBase = round(s.weeklyPay - sw.bills - sw.groceries - s.weeklyBudget);
  const sav = Math.max(0, Math.min(val, Math.max(0, poolBase)));
  s.weeklySavings = sav;
  const ex = round(poolBase - sav);
  if ($('#sav-amt')) $('#sav-amt').textContent = money(sav);
  const exEl = $('#extra-amt');
  if (exEl) { exEl.textContent = money(ex); exEl.classList.toggle('negtext', ex < 0); }
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  maybeRollCard();
  const fe = e.target.closest('[data-edit]'); if (fe && edit) return editClick(fe);
  const fl = e.target.closest('[data-flow]'); if (fl && flow) return flowClick(fl);
  const ft = e.target.closest('[data-track]'); if (ft && track) return trackClick(ft);
  const fr = e.target.closest('[data-ret]'); if (fr && returnPlan) return returnClick(fr);
  if (e.target === $('#sheet')) return closeSheet();
  const tab = e.target.closest('#tabs button');
  if (tab) { if (sel.ids.size) resetSel(); ui.tab = tab.dataset.tab; ui.actLimit = ACT_PAGE; scrollTo(0, 0); return render(); }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id, i = +b.dataset.i;
  switch (b.dataset.act) {
    case 'log': return openFlow();
    case 'log-xfer': return openFlow({ category: id });
    case 'week': resetSel(); return openWeek();
    case 'sel-done': { resetSel(); if (!$('#sheet').hidden) return openWeek(); return render(); }
    case 'tx-toggle': {
      const now = sel.ids.has(id) ? (sel.ids.delete(id), false) : (sel.ids.add(id), true);
      b.classList.toggle('on', now);
      b.setAttribute('aria-pressed', String(now));
      const row = b.closest('.tx'); if (row) row.classList.toggle('selected', now);
      return renderSelBar();
    }
    case 'loan-toggle': { ui.openLoan = ui.openLoan === id ? null : id; return render(); }
    case 'loan-extra-reset': { const l = loanById(id); if (l) { l.extra = 0; saveSettings(); } return render(); }
    case 'loan-lock': { const [lid, date] = id.split('|'); const l = loanById(lid); if (l) { l.extras = { ...(l.extras || {}), [date]: Math.max(0, round(l.extra || 0)) }; saveSettings(); } return render(); }
    case 'loan-skip': { const [lid, date] = id.split('|'); const l = loanById(lid); if (l) { l.extras = { ...(l.extras || {}), [date]: 0 }; saveSettings(); } return render(); }
    case 'loan-unlock': { const [lid, date] = id.split('|'); const l = loanById(lid); if (l) { const ex = { ...(l.extras || {}) }; delete ex[date]; l.extras = ex; saveSettings(); } return render(); }
    case 'loan-delete': return deleteLoan(id);
    case 'loan-add': {
      addLoan(); return;
    }
    case 'inv-preset': { S().finance.invest.rate = parseFloat(id) || 0; saveSettings(); return render(); }
    case 'week-reset': { S().weekResetAt = weekStats(S(), store.txs).start; saveSettings(); closeSheet(); return render(); }
    case 'week-unreset': { S().weekResetAt = null; saveSettings(); closeSheet(); return render(); }
    case 'overage-view': return openOverage();
    case 'plan-clear': { planEdits()[id] = 0; savePlanDraft(); commitPlan(); return render(); }
    case 'cc-match': {
      const r = cardReconcile();
      if (!r || Math.abs(r.diff) < 0.01) return;
      S().cc = { ...S().cc, chargesAdj: round((S().cc.chargesAdj || 0) + r.diff) };
      saveSettings(); render();
      return toast(`Tracked balance set to ${money(r.target)}`);
    }
    case 'cc-split-cover': {
      const now = new Date();
      const cp2 = cardPlan(S(), planTxsFor(S(), store.txs, now), now);
      // Leftover first, since it costs you nothing you had planned, then the
      // same share from spending and savings so neither empties before the other.
      const rest = round(Math.max(0, cp2.perWeek - round(cp2.extra)));
      const pot = round((S().weeklyBudget || 0) + (S().weeklySavings || 0));
      const pct = pot > 0 ? Math.min(100, round((rest / pot) * 100)) : 0;
      S().cc = { ...S().cc, splitPct: { left: 100, spend: pct, save: pct } };
      saveSettings(); render();
      return toast(rest > 0 ? `All your leftover plus ${pct}% of each budget` : 'Your leftover covers it');
    }
    case 'cc-week-done': {
      const w = weekPaidState(S(), store.txs, new Date(), S().weekStartDay ?? 5);
      S().cc = { ...S().cc, paidThrough: w.payday };
      saveSettings(); render();
      return toast("Done for this week — the rest is spread over the weeks left");
    }
    case 'cc-week-more': {
      const w = weekPaidState(S(), store.txs, new Date(), S().weekStartDay ?? 5);
      S().cc = { ...S().cc, paidThrough: 'more:' + w.payday };
      saveSettings(); render();
      return toast('Reopened — add the rest when you can');
    }
    case 'cc-pay-clear': { const e = { ...(S().cc.planEdits || {}) }; delete e[id]; S().cc = { ...S().cc, planEdits: e }; saveSettings(); return render(); }
    case 'cc-edits-reset': { S().cc = { ...S().cc, planEdits: {} }; saveSettings(); return render(); }
    case 'cc-mode': { S().cc = { ...S().cc, mode: id }; saveSettings(); return render(); }
    case 'catavg-view': return openCatAvg(id);
    case 'avg-toggle': { const t = store.txs.find((x) => x.id === id); if (t) updateTx(id, { exAvg: !t.exAvg }); if (avgCat) openCatAvg(avgCat); return; }
    case 'track-later': return openTrack();
    case 'returns-view': return openReturns();
    case 'return-done': {
      // The purchase was already cancelled when you flagged it, so nothing moves —
      // this just ticks it off the reminder list.
      S().returns = (S().returns || []).filter((x) => x.id !== id); saveSettings();
      render(); openReturns(); toast('Returned'); return;
    }
    case 'return-del': {
      // Not returning it after all — the purchase counts again.
      const r = (S().returns || []).find((x) => x.id === id);
      if (r && r.txId) updateTx(r.txId, { returned: 0 });
      S().returns = (S().returns || []).filter((x) => x.id !== id); saveSettings();
      render(); openReturns(); toast('Back in your spending'); return;
    }
    case 'finish-loose': return openPending();
    case 'finish-item': { const it = (S().pending || []).find((x) => x.id === id); closeSheet(); if (it) openFlow({ amt: String(it.amount), pendingId: it.id, amtLocked: true, note: it.note || '', date: it.date }); return; }
    case 'pending-ignore': {
      const it = (S().pending || []).find((x) => x.id === id);
      if (!it) return;
      return ignoreMerchant(it);
    }
    case 'pending-del': return discardLoose(id);
    case 'pending-clear': return discardAllLoose();
    case 'plan-week': {
      const d = +id;
      ui.weekOff = d === 0 ? 0 : (ui.weekOff || 0) + d;
      return render();   // each week keeps its own plan now, so nothing to clear
    }
    case 'goal-clear': S().weeklyGoal = null; saveSettings(); return render();
    case 'plan-reset': ui.planDraft[planKey()] = {}; savePlanDraft(); commitPlan(); return render();
    case 'plan-reset-field': { delete planEdits()[id]; savePlanDraft(); commitPlan(); return render(); }
    case 'plan-bills-needed': { planEdits().bills = round(parseFloat(id) || 0); savePlanDraft(); commitPlan(); return render(); }
    case 'pay-live': { ui.payLive = !ui.payLive; savePayLive(); delete planEdits().pay; savePlanDraft(); commitPlan(); return render(); }
    case 'plan-live': { ui.planLive = !ui.planLive; savePlanLive(); delete planEdits().everyday; savePlanDraft(); commitPlan(); return render(); }
    case 'trends': return openTrends();
    case 'sheet-close': return closeSheet();
    case 'goto': ui.tab = id; scrollTo(0, 0); return render();
    case 'cat-filter': { ui.filter = id; ui.all = false; ui.tab = 'home'; render(); const el = $('#actlist'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    case 'cat-toggle': ui.openCat = ui.openCat === id ? null : id; return render();
    case 'prev': case 'next': { const d = parseYmd(ui.month + '-01'); d.setMonth(d.getMonth() + (b.dataset.act === 'next' ? 1 : -1)); ui.month = monthKey(d); ui.actLimit = ACT_PAGE; return render(); }
    case 'filter': ui.filter = id; ui.actLimit = ACT_PAGE; return render();
    case 'all': ui.all = !ui.all; ui.actLimit = ACT_PAGE; return render();
    case 'act-more': { ui.actLimit += ACT_PAGE; $('#actlist').innerHTML = activityList(); return; }
    case 'tx': { const t = store.txs.find((x) => x.id === id); if (t) openEdit(t); return; }
    case 'addcat': return addCategory();
    case 'delcat': return deleteCategory(i);
    case 'addbill': return addBill();
    case 'delbill': return deleteBill(i);
    case 'billedit': return openBillEdit(i);
    case 'bill-done': closeSheet(); return render();
    case 'bh-add': {
      const b = S().bills[billEdit]; b.history = b.history || [];
      const months = b.history.map((h) => h.month).sort();
      const def = months.length ? prevYm(months[0]) : today().slice(0, 7);
      b.history.push({ id: uid(), month: def, amount: 0 });
      saveSettings(); return drawBillEdit();
    }
    case 'bh-del': { const b = S().bills[billEdit]; b.history = (b.history || []).filter((h) => h.id !== id); saveSettings(); return drawBillEdit(); }
    case 'bank-open': bankUI.on = true; return bankRun('open', () => bankLoad(true));
    case 'bank-signin': return bankRun('signin', async () => { const b = await bankMod(); if (await b.signIn()) toast('Signed in'); await bankLoad(false); });
    case 'bank-signout': return bankRun('signout', async () => { const b = await bankMod(); await b.signOutNow(); bankUI.user = null; bankUI.items = []; bankUI.inbox = []; toast('Signed out'); });
    case 'bank-connect': return bankRun('connect', async () => {
      const b = await bankMod();
      const r = await b.connect();
      if (r && r.linked) {
        const n = (r.linked.accounts || []).length;
        toast(`Linked ${n} account${n === 1 ? '' : 's'}`);
        await bankLoad(false);
      } else if (r && r.exited) {
        bankUI.err = r.status === 'never opened'
          ? "Plaid Link didn't open. If your browser blocked a pop-up, allow it for this site and try again."
          : `Closed before a bank was linked (${r.status}).`;
      }
    });
    case 'bank-sync': return bankRun('sync', async () => {
      const b = await bankMod();
      const added = await syncAll(b);
      S().bankSyncAt = Date.now(); saveSettings();
      const bad = bankUI.progress.filter((p) => p.state === 'failed');
      if (bad.length) bankUI.err = `${bad.map((p) => p.name).join(', ')} couldn't be read.`;
      toast(added ? `${added} new to review` : 'Nothing new');
    });
    case 'bank-unlink': { unlinkBank(id); return; }
    case 'billq-drop': return billqRule(id, '__skip');
    case 'payer-add': return addPayer();
    case 'payer-del': {
      const list = [...(S().incomePayers || [])];
      list.splice(i, 1);
      S().incomePayers = list; saveSettings(); render();
      return;
    }
    case 'rule-del': {
      const m = { ...(S().txMatch || {}) };
      delete m[id];
      S().txMatch = m; saveSettings(); render();
      return toast('Rule forgotten');
    }
    case 'bank-activity': return openActivity(30);
    case 'activity-days': { if (activity) openActivity(+id, activity.acct); return; }
    case 'activity-fresh': { if (activity) openActivity(activity.days, activity.acct, true); return; }
    case 'activity-acct': { if (activity) { activity.acct = id; drawActivity(); } return; }
    case 'activity-log': {
      const t = (activity && activity.rows || []).find((x) => x.id === id);
      if (!t) return;
      closeSheet();
      return openFlow({ amt: String(t.amount), note: t.name || '', date: t.date });
    }
    case 'inbox-accept': return inboxAccept(id);
    case 'inbox-drop': return bankRun('row-' + id, async () => {
      const b = await bankMod(); await b.dropInbox(id);
      bankUI.inbox = bankUI.inbox.filter((x) => x.id !== id); delete bankUI.pick[id];
    });
    case 'reimport': { const n = reimportHistory(); toast(n ? `Restored ${n} line items` : 'Everything is already imported'); return; }
  }
});

// Select the whole value when a numeric field is focused, so typing replaces it
// (no need to delete a leftover 0).
document.addEventListener('focusin', (e) => {
  if (e.target.matches('input.plancell, input.ccinput, input.fin-num, input.sheet-input, input[data-billsbal], input[data-cc], input[data-set], input[data-cat], input[data-bill], input[data-bh]')) {
    try { e.target.select(); } catch {}
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { ui.q = e.target.value; ui.actLimit = ACT_PAGE; $('#actlist').innerHTML = activityList(); }
  else if (e.target.id === 'sav-slider') slideSavings(+e.target.value);
  else if (e.target.dataset.plan) { planEdits()[e.target.dataset.plan] = parseNum(e.target.value); savePlanDraft(); planRecalc(); }
});

document.addEventListener('change', (e) => {
  const t = e.target, num = () => parseNum(t.value);
  if (t.hasAttribute('data-weeklygoal')) {
    const v = String(t.value).trim();
    S().weeklyGoal = v === '' ? null : Math.max(0, parseNum(v));
    saveSettings(false);
    planRecalc();
    // Refresh the row in place rather than redrawing the page under the tap.
    const row = $('.goalrow');
    if (row) {
      const on = weeklyGoal(S()) != null;
      row.classList.toggle('on', on);
      const sub = row.querySelector('.g-s');
      if (sub) sub.textContent = on ? 'Yours — overrides the card trim' : 'Working it out for you';
    }
    return;
  }
  if (t.dataset.plan) { planEdits()[t.dataset.plan] = parseNum(t.value); savePlanDraft(); commitPlan(); return; }
  if (t.dataset.inboxCat) { bankUI.pick[t.dataset.inboxCat] = t.value; return; }
  if (t.dataset.billq) {
    bankUI.billpick[t.dataset.billq] = t.value;
    if (t.value) billqRule(t.dataset.billq, t.value);   // saves on pick, no second tap
    return;
  }
  if (t.dataset.acctRole) {
    const [itemId, acct] = t.dataset.acctRole.split('|');
    const item = bankUI.items.find((x) => x.itemId === itemId);
    if (item) {
      item.roles = { ...(item.roles || {}), [acct]: t.value };
      bankRun('roles', async () => { const b = await bankMod(); await b.setRoles(itemId, item.roles); await bankLoad(false); });
    }
    return;
  }
  if (t.id === 'sav-slider') { slideSavings(+t.value); saveSettings(); return; }
  if (t.dataset.set === 'iconStyle') { S().iconStyle = t.value === 'emoji' ? 'emoji' : 'symbol'; saveSettings(); return; }
  if (t.dataset.set) { S()[t.dataset.set] = num(); saveSettings(); }
  else if (t.hasAttribute('data-billsbal')) { S().billsAcct = { bal: num(), asOf: today() }; saveSettings(); render(); return; }
  else if (t.dataset.cc === 'start') { S().cc = { ...S().cc, start: num(), asOf: today(), asOfAt: Date.now(), chargesAdj: 0 }; saveSettings(); }
  else if (t.dataset.cc === 'manual') { S().cc = { ...S().cc, manual: num() }; saveSettings(); }
  else if (t.dataset.splitpct || t.dataset.splitamt) {
    const side = t.dataset.splitpct || t.dataset.splitamt;
    const budget = side === 'spend' ? (S().weeklyBudget || 0)
      : side === 'save' ? (S().weeklySavings || 0)
      : round(cardPlan(S(), planTxsFor(S(), store.txs, new Date()), new Date()).extra);
    // The right-hand box is what you keep, so the percentage is how much of the
    // budget giving that away leaves behind.
    const pct = t.dataset.splitpct
      ? parseNum(t.value)
      : (budget > 0 ? ((budget - parseNum(t.value)) / budget) * 100 : 0);
    const v = Math.max(0, Math.min(100, round(pct)));
    S().cc = { ...S().cc, splitPct: { ...splitPct(S()), [side]: v } };
    saveSettings(false); render(); return;
  }
  else if (t.dataset.ccPay || t.dataset.ccDelta) {
    const date = t.dataset.ccPay || t.dataset.ccDelta;
    const sch = weekPlan(S(), store.txs, new Date()).sch;
    const row = sch.payments.find((x) => x.date === date);
    if (!row || row.paid) return;
    const planned = sch.autoPerWeek;
    const total = t.dataset.ccDelta
      ? round(planned + (t.value.trim() === '' ? 0 : num()))
      : round(t.value.trim() === '' ? planned : num());
    const e = { ...(S().cc.planEdits || {}) };
    if (Math.abs(total - planned) < 0.005) delete e[date]; else e[date] = Math.max(0, total);
    S().cc = { ...S().cc, planEdits: e };
    saveSettings(); render(); return;
  }
  else if (t.dataset.ovignore) { updateTx(t.dataset.ovignore, { exBudget: !t.checked }); openOverage(); render(); return; }
  else if (t.dataset.billfix) { S().bills[billEdit].amount = num(); saveSettings(); drawBillEdit(); return; }
  else if (t.hasAttribute('data-billevery')) { S().bills[billEdit].everyMonths = Math.max(1, Math.round(+t.value || 1)); saveSettings(); drawBillEdit(); render(); return; }
  else if (t.hasAttribute('data-billavg')) { S().bills[billEdit].useAvg = t.checked; saveSettings(); drawBillEdit(); render(); return; }
  else if (t.dataset.bh) { const h = (S().bills[billEdit].history || []).find((x) => x.id === t.dataset.bh); if (h) { h[t.dataset.f] = t.dataset.f === 'amount' ? num() : (t.value || h.month); saveSettings(); drawBillEdit(); } return; }
  else if (t.dataset.loanextra) { const l = loanById(t.dataset.loanextra); if (l) { l.extra = Math.max(0, num()); saveSettings(); } }
  else if (t.dataset.loanbal) { const l = loanById(t.dataset.loanbal); if (l) { const cur = loanStats(l, new Date()).balance; l.adjust = round((l.adjust || 0) + (Math.max(0, num()) - cur)); saveSettings(); } }
  else if (t.dataset.loanpay) { const [lid, date] = t.dataset.loanpay.split('|'); const l = loanById(lid); if (l) { const ex = { ...(l.extras || {}) }; if (t.value.trim() === '') delete ex[date]; else ex[date] = Math.max(0, num()); l.extras = ex; saveSettings(); } }
  else if (t.dataset.inv) { const iv = S().finance.invest, f = t.dataset.inv; iv[f] = f === 'rate' ? Math.max(0, num()) / 100 : Math.max(0, num()); saveSettings(); }
  else if (t.dataset.catavg) { S().categories[+t.dataset.catavg].useAvg = t.checked; saveSettings(); }
  else if (t.dataset.cat) { const c = S().categories[+t.dataset.cat]; c[t.dataset.field] = t.type === 'checkbox' ? t.checked : num(); saveSettings(); }
  else if (t.dataset.bill) {
    const b = S().bills[+t.dataset.bill], f = t.dataset.field;
    b[f] = f === 'name' ? t.value : f === 'day' ? Math.min(31, Math.max(1, Math.round(num()) || 1)) : num(); saveSettings();
  } else return;
  render();
});

let interacted = false;
document.addEventListener('pointerdown', () => { interacted = true; }, true);

loadLocal();
maybeRollCard();
render();
maybePendingPrompt();                                   // from localStorage, if any
setTimeout(() => { if (!interacted) maybePendingPrompt(); pendingPromptShown = true; }, 3000);  // catch cloud-synced pending unless the user is already busy
initFirebase();
