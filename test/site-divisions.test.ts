import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RULES } from '../src/rules.ts';
import { validate } from '../src/validate.ts';
import { DIVISIONS, RULE_COUNTS, divisionOf, faultyInvoice, faultyReturn, isMapped } from '../site/divisions.ts';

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

test('the faulty return breaks only the rules that compare it with its original and earlier return', () => {
  const { document, original, previousReturns } = faultyReturn();
  assert.deepEqual(validate(original).findings, []);
  assert.deepEqual(validate(previousReturns[0]!, { original }).findings, []);
  assert.deepEqual(validate(document).findings, []);
  const r = validate(document, { original, previousReturns });
  assert.deepEqual(
    r.findings.map((f) => `${f.severity} ${f.rule}`).sort(),
    ['error JOF-STA-005', 'error JOF-STA-007', 'error JOF-STA-009'],
  );
  assert.deepEqual(r.checkedAgainst, { original: { id: 'INV-012', uuid: '6c1f0a52-8e3d-4b7a-9c24-5d8e7f1a2b3c' }, previousReturns: 1 });
});
