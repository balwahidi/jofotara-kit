import { RULES, RULE_MAP } from '../src/rules.ts';
import type { Rule, RuleId } from '../src/rules.ts';
import { TEMPLATES, TEMPLATE_ORIGINALS } from '../src/templates.ts';
import { ReturnContextError, validate } from '../src/validate.ts';
import type { Finding, InvoiceSummary, Report } from '../src/validate.ts';
import { DIVISIONS, RULE_COUNTS, divisionOf, faultyInvoice, faultyReturn } from './divisions.ts';
import type { DivisionKey } from './divisions.ts';
import { STRINGS } from './i18n.ts';
import type { ContextProblem, Lang, Strings } from './i18n.ts';
import { RETURN_CONTEXT_RULES, plainReport } from './report.ts';

const MAX_BYTES = 5 * 1024 * 1024;
const tooBig = (text: string) => text.length > MAX_BYTES / 3 && new Blob([text]).size > MAX_BYTES;
const LANG_KEY = 'jofotara-kit.lang';
/** Each example is a document, and for returns the invoice it returns from and any earlier returns. */
interface Example {
  document: string;
  original?: string;
  previousReturns?: string[];
}
const EXAMPLES: Record<string, () => Example> = {
  ...Object.fromEntries(
    Object.entries(TEMPLATES).map(([name, make]) => {
      const original = TEMPLATE_ORIGINALS[name as keyof typeof TEMPLATE_ORIGINALS];
      return [name, () => ({ document: make(), original: original?.() })];
    }),
  ),
  faulty: () => ({ document: faultyInvoice() }),
  'faulty-return': faultyReturn,
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLTextAreaElement>('input');
const results = $<HTMLDivElement>('results');
const statusLine = $<HTMLParagraphElement>('status');
const examples = $<HTMLSelectElement>('examples');
const fileInput = $<HTMLInputElement>('file');
const message = $<HTMLParagraphElement>('input-message');
const tabsList = $<HTMLOListElement>('tabs');
const rail = $<HTMLElement>('rail');
const board = $<HTMLElement>('board');
const rulesDetails = $<HTMLDetailsElement>('rules');
const rulesFilter = $<HTMLInputElement>('rules-filter');
const rulesTable = $<HTMLTableElement>('rules-table');
const rulesNone = $<HTMLParagraphElement>('rules-none');
const contextSection = $<HTMLElement>('context');
const original = $<HTMLTextAreaElement>('original');
const originalMessage = $<HTMLParagraphElement>('original-message');
const originalFile = $<HTMLInputElement>('original-file');
const previousList = $<HTMLOListElement>('previous');
const addPrevious = $<HTMLButtonElement>('add-previous');

/** One earlier return: its own textarea, remove button and message line. */
interface Previous {
  item: HTMLLIElement;
  label: HTMLLabelElement;
  textarea: HTMLTextAreaElement;
  remove: HTMLButtonElement;
  message: HTMLParagraphElement;
}
const previous: Previous[] = [];
let previousSerial = 0;
/** Why the context couldn't be used: shown under the original (index undefined) or under earlier return `index`. */
let contextError: { code: ContextProblem; index?: number } | undefined;

let lang: Lang = pickLang();
let t: Strings = STRINGS[lang];
let current: Report | undefined;
let messageKey: 'tooLarge' | 'readError' | 'checkFailed' | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
/** The section the reader has open: its divider board sits behind the result and its tab stands out. */
let openKey: DivisionKey | undefined;
let lastFlagged = '';

/** Arabic first: ?lang= wins, then the visitor's last choice, then Arabic. */
function pickLang(): Lang {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'ar' || q === 'en') return q;
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored === 'ar' || stored === 'en') return stored;
  } catch {
    // storage blocked: fall through
  }
  return 'ar';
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
const narrow = () => matchMedia('(max-width: 52rem)').matches;
const smooth = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
const severityLabel = (s: Rule['severity']) => el('span', { class: `sev sev-${s}` }, s === 'error' ? t.error : t.warning);
const codes = (key: DivisionKey) => DIVISIONS.find((d) => d.key === key)!.prefixes.join(' · ');

/** Counts without the zero part: "Errors: 2" rather than "Errors: 2 · Warnings: 0". */
function tally(errors: number, warnings: number): string {
  const parts = [errors > 0 && `${t.errorsLabel}: ${errors}`, warnings > 0 && `${t.warningsLabel}: ${warnings}`];
  return parts.filter(Boolean).join(' · ');
}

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
  for (const node of document.querySelectorAll<HTMLElement>('[data-i18n-label]')) {
    const value = t[node.dataset.i18nLabel as keyof Strings];
    if (typeof value === 'string') node.setAttribute('aria-label', value);
  }
  $<HTMLParagraphElement>('context-intro').textContent = t.contextIntro(RETURN_CONTEXT_RULES);
  const toggle = $<HTMLButtonElement>('lang-toggle');
  toggle.textContent = t.otherLang;
  toggle.lang = lang === 'ar' ? 'en' : 'ar';
  $('version').textContent = t.version(__VERSION__);
  $('footer-engine').textContent = t.footerEngine(__VERSION__);
  $('rules-count').textContent = t.rulesCount(RULES.length);
  rulesFilter.placeholder = t.rulesFilter;
  fillExamples();
  renderRules();
  message.textContent = messageKey ? t[messageKey] : '';
  renumberPrevious();
  showContextError();
  render();
}

function fillExamples() {
  const selected = examples.value;
  examples.replaceChildren(el('option', { value: '' }, t.examplesPlaceholder));
  for (const name of Object.keys(EXAMPLES)) {
    examples.append(el('option', { value: name }, t.examplesList[name] ?? name));
  }
  examples.value = selected;
}

// ---------- tab rail ----------

const tabs = new Map<DivisionKey, { item: HTMLLIElement; button: HTMLButtonElement; name: HTMLSpanElement; count: HTMLSpanElement }>();

function buildTabs() {
  for (const d of DIVISIONS) {
    const name = el('span', { class: 'tab-name' });
    const count = el('span', { class: 'tab-count', 'aria-hidden': 'true' });
    const button = el(
      'button',
      { type: 'button', class: 'tab' },
      el('span', { class: 'tab-code', dir: 'ltr', 'aria-hidden': 'true' }, codes(d.key)),
      name,
      count,
    );
    button.addEventListener('click', () => openDivision(d.key));
    const item = el('li', { 'data-division': d.key }, button);
    // Each tab is as tall as its share of the rules.
    item.style.flexGrow = String(RULE_COUNTS[d.key]);
    tabsList.append(item);
    tabs.set(d.key, { item, button, name, count });
  }
}

function updateTabs(r: Report | undefined) {
  for (const d of DIVISIONS) {
    const tab = tabs.get(d.key)!;
    const found = r ? r.findings.filter((f) => divisionOf(f.rule) === d.key) : [];
    const errors = found.filter((f) => f.severity === 'error').length;
    const warnings = found.length - errors;
    tab.name.textContent = t.divisions[d.key];
    tab.item.classList.toggle('flagged', found.length > 0);
    tab.count.replaceChildren(
      ...(errors ? [el('span', { class: 'n-error' }, String(errors))] : []),
      ...(warnings ? [el('span', { class: 'n-warning' }, String(warnings))] : []),
    );
    tab.button.setAttribute('aria-label', found.length ? `${t.divisions[d.key]} (${tally(errors, warnings)})` : t.divisions[d.key]);
  }
}

function flaggedKeys(r: Report | undefined): DivisionKey[] {
  const touched = new Set(r?.findings.map((f) => divisionOf(f.rule)));
  return DIVISIONS.map((d) => d.key).filter((k) => touched.has(k));
}

function setOpen(key: DivisionKey | undefined) {
  openKey = key;
  if (key) board.dataset.division = key;
  else delete board.dataset.division;
  for (const [k, tab] of tabs) {
    if (k === key) tab.button.setAttribute('aria-current', 'true');
    else tab.button.removeAttribute('aria-current');
  }
}

/** While reading, the open section is the first group of slips not yet scrolled past. */
function syncOpen() {
  const groups = [...results.querySelectorAll<HTMLElement>('.errata')];
  if (groups.length === 0) return;
  const top = narrow() ? rail.getBoundingClientRect().bottom + 16 : 80;
  const pick = groups.find((g) => g.getBoundingClientRect().bottom > top);
  const key = pick?.dataset.division as DivisionKey | undefined;
  if (key && key !== openKey) setOpen(key);
}

/** A tab opens that section's findings, or its part of the rule index when the document has none there. */
function openDivision(key: DivisionKey) {
  let target = document.getElementById(`errata-${key}`);
  if (target) setOpen(key);
  else {
    rulesFilter.value = '';
    filterRules();
    rulesDetails.open = true;
    target = document.getElementById(`index-${key}`);
  }
  if (!target) return;
  target.scrollIntoView({ block: 'start', behavior: smooth() });
  target.focus({ preventScroll: true });
}

// ---------- rule index ----------

function renderRules() {
  for (const body of [...rulesTable.tBodies]) body.remove();
  for (const d of DIVISIONS) {
    const rules = RULES.filter((r) => divisionOf(r.id) === d.key);
    rulesTable.append(
      el(
        'tbody',
        { 'data-division': d.key },
        el(
          'tr',
          { class: 'index-division', id: `index-${d.key}`, tabindex: '-1' },
          el(
            'th',
            { colspan: '4', scope: 'rowgroup' },
            el(
              'span',
              { class: 'division-line' },
              el('span', { class: 'division-tab' }, t.divisions[d.key]),
              el('span', { class: 'division-codes', dir: 'ltr' }, codes(d.key)),
              el('span', { class: 'division-count' }, t.rulesCount(rules.length)),
            ),
          ),
        ),
        ...rules.map((r) =>
          el(
            'tr',
            { id: `rule-${r.id}`, 'data-search': `${r.id} ${r.title} ${r.fix}`.toLowerCase() },
            el('td', {}, code(r.id)),
            el('td', {}, severityLabel(r.severity)),
            el('td', { class: 'index-source' }, sourceLabel(r)),
            el('td', {}, english('span', r.title)),
          ),
        ),
      ),
    );
  }
  filterRules();
}

function filterRules() {
  const q = rulesFilter.value.trim().toLowerCase();
  let any = false;
  for (const body of rulesTable.tBodies) {
    let shown = 0;
    for (const row of body.rows) {
      if (row.classList.contains('index-division')) continue;
      row.hidden = q !== '' && !(row.dataset.search ?? '').includes(q);
      if (!row.hidden) shown++;
    }
    body.hidden = shown === 0;
    any ||= shown > 0;
  }
  rulesNone.hidden = any;
}

function showRule(id: string) {
  rulesFilter.value = '';
  filterRules();
  rulesDetails.open = true;
  const row = document.getElementById(`rule-${id}`);
  if (!row) return;
  for (const r of rulesTable.querySelectorAll('.highlight')) r.classList.remove('highlight');
  row.classList.add('highlight');
  row.tabIndex = -1;
  row.focus({ preventScroll: true });
  row.scrollIntoView({ block: 'center', behavior: smooth() });
}

// ---------- results ----------

function render() {
  updateContextVisibility();
  updateTabs(current);
  const flagged = flaggedKeys(current);
  rail.classList.toggle('checked', current !== undefined);
  setOpen(openKey && flagged.includes(openKey) ? openKey : flagged[0]);
  // On a phone the tabs are a strip; bring the first flagged one into view when the set changes.
  if (flagged.join() !== lastFlagged) {
    lastFlagged = flagged.join();
    if (flagged[0] && narrow()) tabs.get(flagged[0])!.item.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: smooth() });
  }
  if (!current) {
    statusLine.textContent = '';
    const failed = messageKey === 'tooLarge' || messageKey === 'checkFailed';
    results.replaceChildren(failed && input.value.trim() !== '' ? failedState(t[messageKey!]) : emptyState());
    return;
  }
  const r = current;
  const notCompared = r.invoice?.kind === 'credit-note' && !r.checkedAgainst;
  // A return whose own rules pass but whose original could not be used has not been fully checked.
  const status = !r.ok ? 'fail' : contextError ? 'none' : r.warnings > 0 ? 'warn' : 'ok';
  const word = status === 'ok' ? t.ok : status === 'warn' ? t.okWarnings : status === 'none' ? t.couldNotCompare : t.fail;
  // Screen readers hear only this summary, not the whole report on every keystroke.
  statusLine.textContent = `${word}. ${t.counts(r.errors, r.warnings)}${notCompared ? `. ${t.notCompared(RETURN_CONTEXT_RULES)}` : ''}`;
  const touched = new Set(r.findings.map((f) => divisionOf(f.rule))).size;
  const verdict = el(
    'div',
    { class: `verdict verdict-${status}`, id: 'verdict', tabindex: '-1' },
    heading(word),
    el('p', { class: 'verdict-counts' }, t.counts(r.errors, r.warnings), touched ? ` · ${t.spread(touched, DIVISIONS.length)}` : ''),
    status !== 'fail' && status !== 'none' && el('p', { class: 'verdict-note' }, t.passNote),
    contextLine(r),
    copyBlock(),
  );
  results.replaceChildren(verdict, ...errata(r.findings), r.invoice ? documentSummary(r.invoice) : '');
}

/** The result column's heading is the verdict itself; "Result:" is only spoken. */
function heading(text: string): HTMLHeadingElement {
  return el('h2', { id: 'results-heading', class: 'verdict-word' }, el('span', { class: 'visually-hidden' }, `${t.resultsHeading}: `), text);
}

/** For a return: what it was compared with, or that the comparison was skipped and how to add it. */
function contextLine(r: Report): HTMLElement | undefined {
  if (r.invoice?.kind !== 'credit-note') return undefined;
  if (r.checkedAgainst) {
    const id = r.checkedAgainst.original.id || '—';
    return el('p', { class: 'verdict-note' }, t.checkedAgainst(id, r.checkedAgainst.previousReturns));
  }
  const add = el('button', { type: 'button', class: 'button button-quiet' }, contextError ? t.goToOriginal : t.addOriginal);
  add.addEventListener('click', () => {
    contextSection.hidden = false;
    // Go to the box whose message explains the problem: an earlier return, or the original.
    const e = contextError;
    const box = (e?.code.startsWith('previous-') && e.index !== undefined && previous[e.index]?.textarea) || original;
    box.scrollIntoView({ block: 'center', behavior: smooth() });
    box.focus({ preventScroll: true });
  });
  return el(
    'div',
    { class: 'verdict-context' },
    el('p', { class: 'verdict-note' }, t.notCompared(RETURN_CONTEXT_RULES), contextError ? ` ${t.contextIgnored}` : ''),
    add,
  );
}

function failedState(reason: string): HTMLElement {
  return el('div', { class: 'verdict verdict-none', id: 'verdict', tabindex: '-1' }, heading(t.couldNotCheck), el('p', { class: 'verdict-note' }, reason));
}

function emptyState(): HTMLElement {
  const tryIt = el('button', { type: 'button', class: 'button button-strong' }, t.tryFaulty);
  tryIt.addEventListener('click', () => {
    loadExample('faulty');
    $('verdict')?.focus();
  });
  return el(
    'div',
    { class: 'empty' },
    heading(t.emptyTitle),
    el('p', { class: 'empty-body' }, t.emptyBody(RULES.length, DIVISIONS.length)),
    tryIt,
  );
}

function errata(findings: Finding[]): Node[] {
  if (findings.length === 0) return [];
  const out: Node[] = [];
  if (t.englishNote) out.push(el('p', { class: 'note' }, t.englishNote));
  for (const d of DIVISIONS) {
    const found = findings.filter((f) => divisionOf(f.rule) === d.key);
    if (found.length === 0) continue;
    const errors = found.filter((f) => f.severity === 'error');
    const ordered = [...errors, ...found.filter((f) => f.severity !== 'error')];
    const headId = `errata-${d.key}-heading`;
    out.push(
      el(
        'section',
        { class: 'errata', id: `errata-${d.key}`, 'data-division': d.key, tabindex: '-1', 'aria-labelledby': headId },
        el(
          'h3',
          { class: 'errata-head', id: headId },
          el('span', { class: 'division-tab' }, t.divisions[d.key]),
          el('span', { class: 'division-codes', dir: 'ltr' }, codes(d.key)),
          el('span', { class: 'division-count' }, tally(errors.length, found.length - errors.length)),
        ),
        el('ol', { class: 'slips' }, ...ordered.map(slip)),
      ),
    );
  }
  return out;
}

function slip(f: Finding): HTMLElement {
  const rule = RULE_MAP[f.rule as RuleId];
  const link = el('a', { href: `#rule-${f.rule}`, class: 'rule-id', dir: 'ltr' }, f.rule);
  link.addEventListener('click', (e) => {
    e.preventDefault();
    showRule(f.rule);
  });
  // English rows carry their own direction so they keep one left edge inside an Arabic slip.
  const ltr: Record<string, string> = lang === 'ar' ? { lang: 'en', dir: 'ltr' } : {};
  const rows = el(
    'dl',
    { class: 'slip-rows' },
    el('dt', {}, t.found),
    el('dd', ltr, f.message),
    f.path !== undefined && el('dt', {}, t.at),
    f.path !== undefined && el('dd', { dir: 'ltr', class: 'slip-path' }, code(f.path)),
    el('dt', {}, t.fix),
    el('dd', ltr, f.fix),
  );
  return el(
    'li',
    { class: `slip slip-${f.severity}` },
    el(
      'div',
      { class: 'slip-main' },
      el('p', { class: 'slip-head' }, severityLabel(f.severity), link),
      el('div', { class: 'slip-body' }, rule && english('p', rule.title, 'slip-title'), rows),
    ),
    cite(f),
  );
}

function pages(source: string): Node[] {
  const parts = t.citePages(source).split(/[,،]s*/);
  return parts.map((p, i) => el('span', {}, p, i < parts.length - 1 ? el('span', { class: 'visually-hidden' }, lang === 'ar' ? '، ' : ', ') : ''));
}

/** The margin note: the manual page, set large, because the page is the point. */
function cite(f: Finding): HTMLElement {
  if (f.confidence === 'manual' && f.source) {
    return el(
      'p',
      { class: 'cite' },
      el('span', { class: 'cite-label' }, t.citeManual),
      // One page (or range) per line; the separators stay for screen readers and copy-paste.
      el('span', { class: 'cite-pages' }, ...pages(f.source)),
    );
  }
  return el('p', { class: 'cite cite-plain' }, el('span', { class: 'cite-label' }, f.confidence === 'verified' ? t.citeVerified : t.citeInferred));
}

function documentSummary(inv: InvoiceSummary): HTMLElement {
  const terms = inv.paymentTerms === 'cash' ? t.cash : inv.paymentTerms === 'receivable' ? t.receivable : t.unknownTerms;
  const track = t[inv.track];
  const rows: [string, Node | string][] = [
    [t.kind, inv.kind === 'invoice' ? t.kindInvoice : t.kindReturn],
    [t.typeName, el('span', {}, el('bdi', { dir: 'ltr' }, inv.typeName || '—'), ` · ${terms} · ${track}`)],
    [t.number, code(inv.id || '—')],
    [t.issueDate, code(inv.issueDate || '—')],
    [t.payable, code(amount(inv.payable))],
    [t.uuid, code(inv.uuid || '—')],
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
  return el(
    'section',
    { class: 'spec', 'aria-labelledby': 'spec-heading' },
    el('h3', { id: 'spec-heading', class: 'spec-head' }, t.docHeading),
    dl,
    el('div', { class: 'table-scroll' }, table),
  );
}

function copyBlock(): HTMLElement {
  const button = el('button', { type: 'button', class: 'button' }, t.copy);
  button.addEventListener('click', async () => {
    if (!current) return;
    try {
      const e = contextError;
      const why = e && STRINGS.en.contextErrors[e.code](e.index === undefined ? 0 : e.index + 1);
      await navigator.clipboard.writeText(plainReport('document', current, why));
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
  else if (tooBig(value)) {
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
      setContextError(undefined);
      render();
      return;
    }
  }
  setMessage(undefined);
  // Set the context message once per check, so an unchanged alert is not announced again on every keystroke.
  setContextError(current?.invoice?.kind === 'credit-note' && original.value.trim() !== '' ? checkWithContext(value) : undefined);
  render();
}

/** Compare a return with its original and earlier returns; on an unusable context keep the plain result and say why. */
function checkWithContext(value: string): typeof contextError {
  const filled = previous.map((p, i) => ({ i, value: p.textarea.value })).filter((p) => p.value.trim() !== '');
  // The same 5 MB limit as the document itself, so a huge paste cannot stall every check.
  if (tooBig(original.value)) return { code: 'original-too-large' };
  const big = filled.find((p) => tooBig(p.value));
  if (big) return { code: 'previous-too-large', index: big.i };
  try {
    current = validate(value, { original: original.value, previousReturns: filled.map((p) => p.value) });
    return undefined;
  } catch (e) {
    if (!(e instanceof ReturnContextError)) return { code: 'failed' };
    // The validator counts only the earlier returns it was given; map back to the box on screen.
    const index = e.index === undefined ? undefined : filled[e.index]?.i;
    return { code: e.code, index };
  }
}

function setContextError(error: typeof contextError) {
  contextError = error;
  showContextError();
}

/** role=alert lines are announced when their text changes, so only touch them when it does. */
function say(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

function showContextError() {
  const e = contextError;
  const onPrevious = e !== undefined && e.code.startsWith('previous-') && e.index !== undefined;
  say(originalMessage, e && !onPrevious ? t.contextErrors[e.code](0) : '');
  previous.forEach((p, i) => {
    say(p.message, e && onPrevious && e.index === i ? t.contextErrors[e.code](i + 1) : '');
  });
}

/** The context section shows for a return, or once something has been put in it. */
function updateContextVisibility() {
  const isReturn = current?.invoice?.kind === 'credit-note';
  contextSection.hidden = !(isReturn || original.value.trim() !== '' || previous.some((p) => p.textarea.value.trim() !== ''));
}

function scheduleCheck(size: number) {
  clearTimeout(timer);
  // Large documents take a moment to check; wait for a longer pause in typing.
  timer = setTimeout(check, size > 500_000 ? 1000 : 250);
}

function renumberPrevious() {
  previous.forEach((p, i) => {
    p.label.textContent = t.previousLabel(i + 1);
    p.remove.textContent = t.remove;
    p.remove.setAttribute('aria-label', t.removePrevious(i + 1));
  });
}

function addPreviousReturn(value = ''): Previous {
  const id = `previous-${++previousSerial}`;
  const label = el('label', { for: id, class: 'input-label' });
  const message = el('p', { id: `${id}-message`, class: 'input-message', role: 'alert' });
  const textarea = el('textarea', {
    id,
    class: 'textarea-short',
    dir: 'ltr',
    spellcheck: 'false',
    autocomplete: 'off',
    autocapitalize: 'off',
    wrap: 'off',
    'aria-describedby': `${id}-message`,
  });
  textarea.value = value;
  const remove = el('button', { type: 'button', class: 'button button-quiet' });
  const item = el('li', {}, el('div', { class: 'previous-head' }, label, remove), textarea, message);
  const entry: Previous = { item, label, textarea, remove, message };
  textarea.addEventListener('input', () => scheduleCheck(textarea.value.length));
  remove.addEventListener('click', () => {
    previous.splice(previous.indexOf(entry), 1);
    item.remove();
    renumberPrevious();
    addPrevious.focus();
    check();
  });
  previous.push(entry);
  previousList.append(item);
  renumberPrevious();
  return entry;
}

function clearContext() {
  original.value = '';
  for (const p of previous) p.item.remove();
  previous.length = 0;
}

function setMessage(key: typeof messageKey) {
  messageKey = key;
  message.textContent = key ? t[key] : '';
}

function loadExample(name: string) {
  const make = EXAMPLES[name];
  if (!make) return;
  const ex = make();
  input.value = ex.document;
  // A return example brings its original so the full check runs; an invoice example clears the context.
  clearContext();
  original.value = ex.original ?? '';
  for (const p of ex.previousReturns ?? []) addPreviousReturn(p);
  examples.value = name;
  check();
}

function loadFile(file: File, into: HTMLTextAreaElement, show: HTMLParagraphElement) {
  const fail = (key: 'tooLarge' | 'readError') => {
    if (into === input) setMessage(key);
    else show.textContent = t[key];
  };
  if (file.size > MAX_BYTES) {
    fail('tooLarge');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    into.value = String(reader.result ?? '');
    if (into === input) examples.value = '';
    check();
  };
  reader.onerror = () => fail('readError');
  reader.readAsText(file);
}

input.addEventListener('input', () => scheduleCheck(input.value.length));
original.addEventListener('input', () => scheduleCheck(original.value.length));
originalFile.addEventListener('change', () => {
  const file = originalFile.files?.[0];
  if (file) loadFile(file, original, originalMessage);
  originalFile.value = '';
});
addPrevious.addEventListener('click', () => {
  addPreviousReturn().textarea.focus();
});
examples.addEventListener('change', () => loadExample(examples.value));
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) loadFile(file, input, message);
  fileInput.value = '';
});
$('clear').addEventListener('click', () => {
  input.value = '';
  clearContext();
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
  loadFile(file, input, message);
});
// A file dropped next to the textarea would otherwise make the browser open it, losing the page.
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  if (e.target !== input) e.preventDefault();
});
rulesFilter.addEventListener('input', filterRules);
let syncQueued = false;
addEventListener(
  'scroll',
  () => {
    if (syncQueued) return;
    syncQueued = true;
    requestAnimationFrame(() => {
      syncQueued = false;
      syncOpen();
    });
  },
  { passive: true },
);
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

buildTabs();
applyLanguage();
