import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RETURN_CONTEXT_RULES, plainReport } from '../site/report.ts';
import { TEMPLATES, TEMPLATE_ORIGINALS } from '../src/templates.ts';
import { validate } from '../src/validate.ts';

describe('playground copied report', () => {
  const ret = TEMPLATES['credit-note']();

  it('says a return was compared with its original', () => {
    const text = plainReport('document', validate(ret, { original: TEMPLATE_ORIGINALS['credit-note']() }));
    assert.match(text, /^PASS {2}document/);
    assert.match(text, /checked against original invoice INV-001\n/);
  });

  it('does not pass a return whose original could not be used', () => {
    const text = plainReport('document', validate(ret), 'The original invoice could not be read.');
    assert.match(text, /^NOT COMPARED {2}document/);
    assert.match(text, new RegExp(`${RETURN_CONTEXT_RULES} return rules were skipped: The original invoice could not be read\.`));
  });

  it('keeps FAIL when the return fails on its own', () => {
    assert.match(plainReport('document', validate('<Invoice/>'), 'The original invoice could not be read.'), /^FAIL/);
  });
});
