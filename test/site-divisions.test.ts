import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RULES } from '../src/rules.ts';
import { validate } from '../src/validate.ts';
import { DIVISIONS, RULE_COUNTS, divisionOf, faultyInvoice, isMapped } from '../site/divisions.ts';

test('every rule belongs to a declared playground section', () => {
  const unmapped = RULES.filter((r) => !isMapped(r.id)).map((r) => r.id);
  assert.deepEqual(unmapped, []);
  assert.equal(Object.values(RULE_COUNTS).reduce((a, b) => a + b, 0), RULES.length);
  assert.equal(divisionOf('JOF-LIN-007'), 'lines');
  assert.equal(new Set(DIVISIONS.flatMap((d) => d.prefixes)).size, DIVISIONS.flatMap((d) => d.prefixes).length);
});

test('the faulty example shows one mistake per section it touches', () => {
  const r = validate(faultyInvoice());
  assert.deepEqual(
    r.findings.map((f) => `${f.severity} ${f.rule}`).sort(),
    ['error JOF-HDR-003', 'error JOF-LIN-007', 'error JOF-MTH-008', 'error JOF-PTY-005', 'warning JOF-HDR-008'],
  );
});
