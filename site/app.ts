import { RULES, RULE_MAP } from '../src/rules.ts';
import type { Rule, RuleId } from '../src/rules.ts';
import { TEMPLATES } from '../src/templates.ts';
import type { TemplateName } from '../src/templates.ts';
import { validate } from '../src/validate.ts';
import type { Finding, InvoiceSummary, Report } from '../src/validate.ts';
import { STRINGS } from './i18n.ts';
import type { Lang, Strings } from './i18n.ts';
import { plainReport } from './report.ts';

const MAX_BYTES = 5 * 1024 * 1024;
const LANG_KEY = 'jofotara-kit.lang';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLTextAreaElement>('input');
const results = $<HTMLDivElement>('results');
const statusLine = $<HTMLParagraphElement>('status');
const examples = $<HTMLSelectElement>('examples');
const fileInput = $<HTMLInputElement>('file');
const message = $<HTMLParagraphElement>('input-message');
const rulesDetails = $<HTMLDetailsElement>('rules');
const rulesFilter = $<HTMLInputElement>('rules-filter');
const rulesBody = $<HTMLTableSectionElement>('rules-body');

let lang: Lang = pickLang();
let t: Strings = STRINGS[lang];
let current: Report | undefined;
let messageKey: 'tooLarge' | 'readError' | 'checkFailed' | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function pickLang(): Lang {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'ar' || q === 'en') return q;
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored === 'ar' || stored === 'en') return stored;
  } catch {
    // storage blocked: fall through
  }
  return navigator.language?.toLowerCase().startsWith('ar') ? 'ar' : 'en';
}

/** Build an element; children are strings (as text nodes) or nodes. Never parses HTML. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) if (c !== undefined && c !== false) node.append(c);
  return node;
}

/** Validator-provided English text; marked as English (and LTR) when the UI is Arabic. */
function english<K extends keyof HTMLElementTagNameMap>(tag: K, text: string, cls = ''): HTMLElementTagNameMap[K] {
  return el(tag, lang === 'ar' ? { class: cls, lang: 'en', dir: 'ltr' } : { class: cls }, text);
}

const code = (text: string) => el('code', { dir: 'ltr' }, text);
const amount = (n: number) => (Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 6 }) : '—');

function sourceLabel(f: { confidence: Rule['confidence']; source?: string }): string {
  if (f.confidence === 'manual') return t.manual(f.source ?? '');
  return f.confidence === 'verified' ? t.verified : t.inferred;
}

// ---------- static text ----------

function applyLanguage() {
  t = STRINGS[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = `${t.pageTitle} · jofotara-kit`;
  for (const node of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const value = t[node.dataset.i18n as keyof Strings];
    if (typeof value === 'string') node.textContent = value;
  }
  const toggle = $<HTMLButtonElement>('lang-toggle');
  toggle.textContent = t.otherLang;
  toggle.lang = lang === 'ar' ? 'en' : 'ar';
  $('footer-engine').textContent = t.footerEngine(__VERSION__);
  rulesFilter.placeholder = t.rulesFilter;
  fillExamples();
  renderRules();
  message.textContent = messageKey ? t[messageKey] : '';
  render();
}

function fillExamples() {
  const selected = examples.value;
  examples.replaceChildren(el('option', { value: '' }, t.examplesPlaceholder));
  for (const name of Object.keys(TEMPLATES)) {
    examples.append(el('option', { value: name }, t.examplesList[name] ?? name));
  }
  examples.value = selected;
}

// ---------- rules table ----------

function renderRules() {
  rulesBody.replaceChildren(
    ...RULES.map((r) =>
      el(
        'tr',
        { id: `rule-${r.id}`, 'data-search': `${r.id} ${r.title} ${r.fix}`.toLowerCase() },
        el('td', {}, code(r.id)),
        el('td', {}, chip(r.severity)),
        el('td', {}, sourceLabel(r)),
        el('td', {}, english('span', r.title)),
      ),
    ),
  );
  filterRules();
}

function filterRules() {
  const q = rulesFilter.value.trim().toLowerCase();
  for (const row of rulesBody.rows) row.hidden = q !== '' && !(row.dataset.search ?? '').includes(q);
}

function showRule(id: string) {
  rulesFilter.value = '';
  filterRules();
  rulesDetails.open = true;
  const row = document.getElementById(`rule-${id}`);
  if (!row) return;
  for (const r of rulesBody.querySelectorAll('.highlight')) r.classList.remove('highlight');
  row.classList.add('highlight');
  row.tabIndex = -1;
  row.focus({ preventScroll: true });
  row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// ---------- results ----------

const chip = (severity: Rule['severity']) => el('span', { class: `chip chip-${severity}` }, severity === 'error' ? t.error : t.warning);

function render() {
  if (!current) {
    statusLine.textContent = '';
    results.replaceChildren(el('p', { class: 'empty' }, t.empty));
    return;
  }
  const r = current;
  const status = !r.ok ? 'fail' : r.warnings > 0 ? 'warn' : 'ok';
  // Screen readers hear only this summary, not the whole report on every keystroke.
  statusLine.textContent = `${status === 'ok' ? t.ok : status === 'warn' ? t.okWarnings : t.fail}. ${t.counts(r.errors, r.warnings)}`;
  const banner = el(
    'div',
    { class: `banner banner-${status}` },
    el('p', { class: 'banner-title' }, status === 'ok' ? t.ok : status === 'warn' ? t.okWarnings : t.fail),
    el('p', { class: 'banner-counts' }, t.counts(r.errors, r.warnings)),
    r.ok && el('p', { class: 'banner-note' }, t.passNote),
  );
  results.replaceChildren(banner, r.invoice ? documentCard(r.invoice) : '', ...findingsBlock(r.findings), copyBlock());
}

function documentCard(inv: InvoiceSummary): HTMLElement {
  const terms = inv.paymentTerms === 'cash' ? t.cash : inv.paymentTerms === 'receivable' ? t.receivable : t.unknownTerms;
  const track = t[inv.track];
  const rows: [string, Node | string][] = [
    [t.kind, inv.kind === 'invoice' ? t.kindInvoice : t.kindReturn],
    [t.typeName, el('span', {}, el('bdi', { dir: 'ltr' }, inv.typeName || '—'), ` · ${terms} · ${track}`)],
    [t.number, code(inv.id || '—')],
    [t.uuid, code(inv.uuid || '—')],
    [t.issueDate, code(inv.issueDate || '—')],
    [t.payable, code(amount(inv.payable))],
  ];
  if (inv.billingReference) {
    const ref = inv.billingReference;
    rows.push([t.original, el('span', {}, code(ref.id || '—'), ' · ', t.originalTotal(amount(ref.total)))]);
  }
  const dl = el('dl', { class: 'facts' });
  for (const [k, v] of rows) dl.append(el('div', {}, el('dt', {}, k), el('dd', {}, v)));

  const table = el(
    'table',
    { class: 'lines' },
    el('caption', {}, t.linesCaption),
    el(
      'thead',
      {},
      el('tr', {}, ...[t.colNo, t.colItem, t.colQty, t.colPrice, t.colTax, t.colTotal].map((h) => el('th', { scope: 'col' }, h))),
    ),
    el(
      'tbody',
      {},
      ...inv.lines.map((l) =>
        el(
          'tr',
          {},
          el('td', { dir: 'ltr' }, l.id),
          el('td', {}, el('bdi', {}, l.name)),
          el('td', { class: 'num', dir: 'ltr' }, amount(l.quantity)),
          el('td', { class: 'num', dir: 'ltr' }, amount(l.price)),
          el('td', { dir: 'ltr' }, l.category ? `${l.category} ${amount(l.rate)}%` : ''),
          el('td', { class: 'num', dir: 'ltr' }, amount(l.payable)),
        ),
      ),
    ),
  );
  return el('section', { class: 'card doc-card', 'aria-label': t.docHeading }, el('h3', {}, t.docHeading), dl, el('div', { class: 'table-scroll' }, table));
}

function findingsBlock(findings: Finding[]): (Node | string)[] {
  if (findings.length === 0) return [];
  const sorted = [...findings.filter((f) => f.severity === 'error'), ...findings.filter((f) => f.severity !== 'error')];
  const list = el('ol', { class: 'findings' });
  for (const f of sorted) {
    const rule = RULE_MAP[f.rule as RuleId];
    const link = el('a', { href: `#rule-${f.rule}`, class: 'rule-id', dir: 'ltr' }, f.rule);
    link.addEventListener('click', (e) => {
      e.preventDefault();
      showRule(f.rule);
    });
    list.append(
      el(
        'li',
        { class: `card finding finding-${f.severity}` },
        el('div', { class: 'finding-head' }, chip(f.severity), link, el('span', { class: 'source' }, sourceLabel(f))),
        rule && english('p', rule.title, 'finding-title'),
        english('p', f.message, 'finding-message'),
        f.path !== undefined && el('p', { class: 'finding-path' }, el('span', { class: 'label' }, `${t.at}: `), code(f.path)),
        el('p', { class: 'finding-fix' }, el('span', { class: 'label' }, `${t.fix}: `), english('span', f.fix)),
      ),
    );
  }
  return [el('h3', { class: 'findings-heading' }, t.findingsHeading), lang === 'ar' ? el('p', { class: 'note' }, t.englishNote) : '', list];
}

function copyBlock(): HTMLElement {
  const button = el('button', { type: 'button', class: 'button' }, t.copy);
  button.addEventListener('click', async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(plainReport('document', current));
      button.textContent = t.copied;
    } catch {
      button.textContent = t.copyFailed;
    }
    setTimeout(() => (button.textContent = t.copy), 2000);
  });
  return el('div', { class: 'copy' }, button, el('p', { class: 'hint' }, t.copyNote));
}

// ---------- input ----------

function check() {
  clearTimeout(timer);
  const value = input.value;
  if (value.trim() === '') current = undefined;
  else if (new Blob([value]).size > MAX_BYTES) {
    current = undefined;
    setMessage('tooLarge');
    render();
    return;
  } else {
    try {
      current = validate(value);
    } catch {
      // Never leave an earlier "No problems found" on screen for a document that wasn't checked.
      current = undefined;
      setMessage('checkFailed');
      render();
      return;
    }
  }
  setMessage(undefined);
  render();
}

function setMessage(key: typeof messageKey) {
  messageKey = key;
  message.textContent = key ? t[key] : '';
}

function loadFile(file: File) {
  if (file.size > MAX_BYTES) {
    setMessage('tooLarge');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    input.value = String(reader.result ?? '');
    examples.value = '';
    check();
  };
  reader.onerror = () => setMessage('readError');
  reader.readAsText(file);
}

input.addEventListener('input', () => {
  clearTimeout(timer);
  // Large documents take a moment to check; wait for a longer pause in typing.
  timer = setTimeout(check, input.value.length > 500_000 ? 1000 : 250);
});
examples.addEventListener('change', () => {
  const name = examples.value as TemplateName;
  if (!name || !(name in TEMPLATES)) return;
  input.value = TEMPLATES[name]();
  check();
});
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) loadFile(file);
  fileInput.value = '';
});
$('clear').addEventListener('click', () => {
  input.value = '';
  examples.value = '';
  check();
  input.focus();
});
input.addEventListener('dragover', (e) => {
  e.preventDefault();
  input.classList.add('dragging');
});
input.addEventListener('dragleave', () => input.classList.remove('dragging'));
input.addEventListener('drop', (e) => {
  input.classList.remove('dragging');
  const file = e.dataTransfer?.files[0];
  if (!file) return;
  e.preventDefault();
  loadFile(file);
});
// A file dropped next to the textarea would otherwise make the browser open it, losing the page.
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  if (e.target !== input) e.preventDefault();
});
rulesFilter.addEventListener('input', filterRules);
$('lang-toggle').addEventListener('click', () => {
  lang = lang === 'ar' ? 'en' : 'ar';
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // storage blocked: the choice lasts for this page only
  }
  // ?lang= wins on load, so keep it in step with the toggle (only the language is ever put in the URL).
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang', lang);
    history.replaceState(null, '', url);
  }
  applyLanguage();
});

applyLanguage();
