import { RULES } from '../src/rules.ts';
import { TEMPLATES } from '../src/templates.ts';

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
