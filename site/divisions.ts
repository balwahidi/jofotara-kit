import { RULES } from '../src/rules.ts';
import { TEMPLATES, sampleCreditNote, sampleInvoice, samplePayable } from '../src/templates.ts';

/** The page's tab rail: rule-id prefixes grouped into the sections a developer fixes in this order. */
export const DIVISIONS = [
  { key: 'request', prefixes: ['ENV', 'AUTH'] },
  { key: 'structure', prefixes: ['XML'] },
  { key: 'header', prefixes: ['HDR', 'PAY'] },
  { key: 'parties', prefixes: ['PTY'] },
  { key: 'lines', prefixes: ['LIN', 'INC'] },
  { key: 'amounts', prefixes: ['MTH', 'AMT'] },
  { key: 'returns', prefixes: ['RET', 'STA'] },
] as const;

export type DivisionKey = (typeof DIVISIONS)[number]['key'];

const prefixOf = (ruleId: string) => ruleId.split('-')[1] ?? '';

/** JOF-LIN-007 → 'lines'. An unknown prefix lands in 'structure' so a new rule still shows; the tests catch it. */
export function divisionOf(ruleId: string): DivisionKey {
  const prefix = prefixOf(ruleId);
  return DIVISIONS.find((d) => (d.prefixes as readonly string[]).includes(prefix))?.key ?? 'structure';
}

export function isMapped(ruleId: string): boolean {
  const prefix = prefixOf(ruleId);
  return DIVISIONS.some((d) => (d.prefixes as readonly string[]).includes(prefix));
}

export const RULE_COUNTS = Object.fromEntries(
  DIVISIONS.map((d) => [d.key, RULES.filter((r) => divisionOf(r.id) === d.key).length]),
) as Record<DivisionKey, number>;

/** The sales invoice template with five common mistakes, for trying the checker. */
export function faultyInvoice(): string {
  const edits: [RegExp, string][] = [
    [/<cbc:IssueDate>(\d{4})-(\d\d)-(\d\d)</, '<cbc:IssueDate>$3/$2/$1<'],
    [/(<cbc:ID>ICV<\/cbc:ID>\s*<cbc:UUID>)1</, '$1A-1<'],
    [/<cbc:ID schemeID="TN">0<\/cbc:ID>/, '<cbc:ID schemeID="NAT">-</cbc:ID>'],
    [/(UN\/ECE 5305">)Z</, '$1E<'],
    [/(<cbc:PayableAmount currencyID="JO">)30\.040000/, '$131.040000'],
  ];
  let xml = TEMPLATES.invoice();
  for (const [from, to] of edits) {
    const next = xml.replace(from, to);
    if (next === xml) throw new Error(`faultyInvoice: ${from} no longer matches the invoice template`);
    xml = next;
  }
  return xml;
}

const FAULTY_ORIGINAL = { id: 'INV-012', uuid: '6c1f0a52-8e3d-4b7a-9c24-5d8e7f1a2b3c' };

/**
 * A sales return with three return-only mistakes, with the invoice it returns from and one return
 * already accepted against it. Each document is fine on its own; the mistakes only show when the
 * return is compared with the other two: receivable instead of cash (JOF-STA-007), a second widget
 * returned beyond the two sold (JOF-STA-005), and bread returned at 6 instead of 5 (JOF-STA-009).
 */
export function faultyReturn(): { document: string; original: string; previousReturns: string[] } {
  const original = sampleInvoice({ ...FAULTY_ORIGINAL, issueDate: '2026-12-01', icv: 12 });
  const ref = { ...FAULTY_ORIGINAL, payable: samplePayable() };
  const earlier = sampleCreditNote(ref, {
    id: 'RET-012-1',
    uuid: '6c1f0a52-8e3d-4b7a-9c24-5d8e7f1a2b01',
    issueDate: '2026-12-03',
    icv: 13,
    lines: [
      { id: 1, name: 'Widget', qty: 1, price: 10, discount: 0.5, taxRate: 16 },
      { id: 3, name: 'Book', qty: 1, price: 3, taxRate: 0 },
    ],
  });
  const document = sampleCreditNote(ref, {
    id: 'RET-012-2',
    uuid: '6c1f0a52-8e3d-4b7a-9c24-5d8e7f1a2b02',
    issueDate: '2026-12-05',
    icv: 14,
    paymentTerms: 'receivable',
    customer: { scheme: 'TN', id: '87654321', name: 'Example Customer LLC' },
    lines: [
      { id: 1, name: 'Widget', qty: 2, price: 10, discount: 1, taxRate: 16 },
      { id: 2, name: 'Bread', qty: 1, price: 6, exempt: true },
    ],
  });
  return { document, original, previousReturns: [earlier] };
}
