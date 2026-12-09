import type { Report } from '../src/validate.ts';

/** Same text as the CLI's printReport (src/cli.ts), without colours. */
export function plainReport(name: string, r: Report): string {
  const kind = r.invoice ? `${r.invoice.kind} ${r.invoice.typeCode}/${r.invoice.typeName}` : 'unparsed';
  const lines = [`${r.ok ? 'PASS' : 'FAIL'}  ${name}  (${kind}, ${r.errors} errors, ${r.warnings} warnings)`];
  for (const f of r.findings) {
    lines.push(`  ${f.severity === 'error' ? 'error  ' : 'warning'} ${f.rule} ${f.message} [${f.source ? `manual ${f.source}` : f.confidence}]`);
    if (f.path) lines.push(`          at ${f.path}`);
    lines.push(`          fix: ${f.fix}`);
  }
  return `${lines.join('\n')}\n`;
}
