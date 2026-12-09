import { RULES } from '../src/rules.ts';
import type { Report } from '../src/validate.ts';

/** How many rules only run when a return is compared with its original (JOF-STA-*). */
export const RETURN_CONTEXT_RULES = RULES.filter((r) => r.id.startsWith('JOF-STA-')).length;

/**
 * Same text as the CLI's printReport (src/cli.ts), without colours, plus how a return was compared.
 * `notCompared` is why the original and earlier returns given could not be used, if they could not.
 */
export function plainReport(name: string, r: Report, notCompared?: string): string {
  const kind = r.invoice ? `${r.invoice.kind} ${r.invoice.typeCode}/${r.invoice.typeName}` : 'unparsed';
  const status = !r.ok ? 'FAIL' : notCompared ? 'NOT COMPARED' : 'PASS';
  const lines = [`${status}  ${name}  (${kind}, ${r.errors} errors, ${r.warnings} warnings)`];
  if (notCompared) {
    lines.push(`  could not compare with the original invoice, so ${RETURN_CONTEXT_RULES} return rules were skipped: ${notCompared}`);
  } else if (r.checkedAgainst) {
    const n = r.checkedAgainst.previousReturns;
    const earlier = n === 0 ? '' : ` and ${n} earlier ${n === 1 ? 'return' : 'returns'}`;
    lines.push(`  checked against original invoice ${r.checkedAgainst.original.id}${earlier}`);
  } else if (r.invoice?.kind === 'credit-note') {
    lines.push(`  not compared with the original invoice, so ${RETURN_CONTEXT_RULES} return rules were skipped`);
  }
  for (const f of r.findings) {
    lines.push(`  ${f.severity === 'error' ? 'error  ' : 'warning'} ${f.rule} ${f.message} [${f.source ? `manual ${f.source}` : f.confidence}]`);
    if (f.path) lines.push(`          at ${f.path}`);
    lines.push(`          fix: ${f.fix}`);
  }
  return `${lines.join('\n')}\n`;
}
