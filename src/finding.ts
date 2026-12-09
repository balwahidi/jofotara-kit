import { RULE_MAP } from './rules.ts';
import type { RuleId } from './rules.ts';
import { pathOf } from './xml.ts';
import type { El } from './xml.ts';
import type { Finding, InvoiceSummary, Report } from './validate.ts';

/** Absolute amount tolerance in JOD (1 fils); a small relative term absorbs precision on large values. */
export const EPS = 0.001;
export const near = (a: number, b: number, abs = EPS) => Math.abs(a - b) <= abs + 1e-6 * Math.max(Math.abs(a), Math.abs(b));

export function finding(rule: RuleId, message: string, el?: El): Finding {
  const { severity, confidence, source, fix } = RULE_MAP[rule];
  return { rule, severity, confidence, ...(source ? { source } : {}), message, ...(el ? { path: pathOf(el) } : {}), fix };
}

export function report(findings: Finding[], invoice?: InvoiceSummary): Report {
  const errors = findings.filter((f) => f.severity === 'error').length;
  return { ok: errors === 0, errors, warnings: findings.length - errors, findings, ...(invoice ? { invoice } : {}) };
}
