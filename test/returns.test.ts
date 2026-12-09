import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TEMPLATES, TEMPLATE_ORIGINALS, sampleCreditNote, sampleInvoice, samplePayable, toRequestBody } from '../src/templates.ts';
import { ReturnContextError, validate } from '../src/validate.ts';
import type { ReturnContextErrorCode } from '../src/validate.ts';

const ORIGINAL = { id: 'INV-001', uuid: '3f2b8c1e-4d5a-4b6c-9e7f-1a2b3c4d5e6f', payable: samplePayable() };
const original = sampleInvoice({ id: ORIGINAL.id, uuid: ORIGINAL.uuid, issueDate: '2026-12-01' });
const WIDGET = { id: 1, name: 'Widget', qty: 1, price: 10, discount: 0.5, taxRate: 16 };
const BOOK = { id: 3, name: 'Book', qty: 1, price: 3, taxRate: 0 };
const returnOf = (n: number, lines = [WIDGET], o: Parameters<typeof sampleCreditNote>[1] = {}) =>
  sampleCreditNote(ORIGINAL, {
    id: `R${n}-INV-001`,
    uuid: `00000000-0000-4000-8000-00000000000${n}`,
    issueDate: '2026-12-05',
    icv: n + 1,
    lines,
    ...o,
  });
const sta = (r: { findings: { rule: string }[] }) => r.findings.map((f) => f.rule).filter((x) => x.startsWith('JOF-STA'));
const throwsCode = (fn: () => unknown, code: ReturnContextErrorCode, index?: number) =>
  assert.throws(fn, (e: unknown) => e instanceof ReturnContextError && e.code === code && e.index === index);

describe('validate with a return context', () => {
  it('passes every return sample against its own original', () => {
    for (const [name, buildOriginal] of Object.entries(TEMPLATE_ORIGINALS)) {
      const ret = TEMPLATES[name as keyof typeof TEMPLATE_ORIGINALS]();
      const r = validate(ret, { original: buildOriginal() });
      assert.deepEqual(r.findings, [], name);
      assert.equal(r.checkedAgainst?.original.id, 'INV-001', name);
      assert.equal(r.checkedAgainst?.previousReturns, 0, name);
    }
  });

  it('allows several partial returns until every quantity is returned', () => {
    const first = returnOf(1, [WIDGET, BOOK]);
    const second = returnOf(2, [WIDGET]);
    assert.deepEqual(validate(first, { original }).findings, []);
    const r = validate(second, { original, previousReturns: [first] });
    assert.deepEqual(r.findings, []);
    assert.equal(r.checkedAgainst?.previousReturns, 1);
  });

  it('flags a line returned beyond what was sold, across earlier returns', () => {
    const r = validate(returnOf(3, [WIDGET]), { original, previousReturns: [returnOf(1, [WIDGET]), returnOf(2, [WIDGET])] });
    assert.deepEqual(sta(r), ['JOF-STA-005']);
    assert.match(r.findings.find((f) => f.rule === 'JOF-STA-005')!.message, /returning 1 after 2 already returned, but only 2 were sold/);
    assert.equal(r.ok, false);
  });

  it('flags resubmitting an accepted return and reusing its number', () => {
    const first = returnOf(1);
    assert.deepEqual(sta(validate(first, { original, previousReturns: [first] })), ['JOF-STA-001']);
    const sameNumber = returnOf(2, [BOOK], { id: 'R1-INV-001' });
    assert.deepEqual(sta(validate(sameNumber, { original, previousReturns: [first] })), ['JOF-STA-002']);
  });

  it('counts an earlier return given twice once, like the mock store', () => {
    const first = returnOf(1, [WIDGET]);
    const r = validate(returnOf(2, [WIDGET]), { original, previousReturns: [first, first] });
    assert.deepEqual(r.findings, []);
    assert.equal(r.checkedAgainst?.previousReturns, 1);
  });

  it('does not count a resubmitted return against itself', () => {
    const both = returnOf(1, [WIDGET, WIDGET].map((w, i) => ({ ...w, id: i === 0 ? 1 : 3, name: i === 0 ? 'Widget' : 'Book', price: i === 0 ? 10 : 3, discount: i === 0 ? 0.5 : 0, taxRate: i === 0 ? 16 : 0 })));
    assert.deepEqual(sta(validate(both, { original, previousReturns: [both] })), ['JOF-STA-001']);
  });

  it('prints summed amounts without float noise', () => {
    const tenths = sampleInvoice({ id: 'INV-T', uuid: ORIGINAL.uuid, issueDate: '2026-12-01', lines: [{ id: 1, name: 'Cable', qty: 1, price: 0.1, taxRate: 0 }, { id: 2, name: 'Plug', qty: 1, price: 0.2, taxRate: 0 }] });
    const ref = { id: 'INV-T', uuid: ORIGINAL.uuid, payable: 0.3 };
    const r1 = sampleCreditNote(ref, { id: 'R1', uuid: '00000000-0000-4000-8000-000000000001', issueDate: '2026-12-02', lines: [{ id: 1, name: 'Cable', qty: 1, price: 0.1, taxRate: 0 }] });
    const r2 = sampleCreditNote(ref, { id: 'R2', uuid: '00000000-0000-4000-8000-000000000002', issueDate: '2026-12-02', lines: [{ id: 2, name: 'Plug', qty: 1, price: 0.2, taxRate: 0 }] });
    const r3 = sampleCreditNote(ref, { id: 'R3', uuid: '00000000-0000-4000-8000-000000000003', issueDate: '2026-12-02', lines: [{ id: 1, name: 'Cable', qty: 1, price: 0.1, taxRate: 0 }] });
    const message = validate(r3, { original: tenths, previousReturns: [r1, r2] }).findings.find((f) => f.rule === 'JOF-STA-005')?.message ?? '';
    assert.doesNotMatch(message, /\d\.\d{7,}/);
  });

  it('flags a returned line that skips its share of the original discount', () => {
    // The original sold 2 Widgets at 10 with a line discount of 1, so each came to 9.5 before tax.
    const noDiscount = returnOf(1, [{ ...WIDGET, discount: 0 }]);
    const r = validate(noDiscount, { original });
    assert.deepEqual(sta(r), ['JOF-STA-010']);
    assert.match(r.findings[0]!.message, /1 returned for 10 before tax, but 1 of the 2 sold came to 9\.5/);
    // A larger discount refunds less, which is the seller's call, not an over-refund.
    assert.deepEqual(sta(validate(returnOf(2, [{ ...WIDGET, discount: 1 }]), { original })), []);
  });

  it('measures the discount share across all returns of a line', () => {
    const first = returnOf(1, [{ ...WIDGET, discount: 0.4 }]);
    // 9.6 + 9.6 = 19.2 for both Widgets, against 19 on the original.
    assert.deepEqual(sta(validate(returnOf(2, [{ ...WIDGET, discount: 0.4 }]), { original, previousReturns: [first] })), ['JOF-STA-010']);
    // 9.6 + 9.4 = 19: the second return makes up for the first.
    assert.deepEqual(sta(validate(returnOf(2, [{ ...WIDGET, discount: 0.6 }]), { original, previousReturns: [first] })), []);
  });

  it('allows for amounts rounded to the fils on the original and on each return', () => {
    // 3.4 m of cable at 0.101 with a discount of 0.104: the original rounds 0.3434 to 0.343, so 0.239 net.
    const cable = sampleInvoice({ id: 'INV-C', uuid: ORIGINAL.uuid, issueDate: '2026-12-01', lines: [{ id: 1, name: 'Cable', qty: 3.4, price: 0.101, discount: 0.104, taxRate: 0 }] });
    const ref = { id: 'INV-C', uuid: ORIGINAL.uuid, payable: validate(cable).invoice!.payable };
    // Each return rounds its gross and its share of the discount to the fils, as computeLines does.
    const part = (n: number, qty: number, discount: number) => sampleCreditNote(ref, { id: `R${n}`, uuid: `00000000-0000-4000-8000-00000000000${n}`, issueDate: '2026-12-02', lines: [{ id: 1, name: 'Cable', qty, price: 0.101, discount, taxRate: 0 }] });
    const first = part(1, 0.4, 0.012); // 0.040 − 0.012 = 0.028
    const second = part(2, 2.5, 0.076); // 0.253 − 0.076 = 0.177, against a share of 0.175735
    assert.deepEqual(sta(validate(first, { original: cable })), []);
    assert.deepEqual(sta(validate(second, { original: cable, previousReturns: [first] })), []);
    assert.deepEqual(sta(validate(second, { original: cable })), []);
    // Skipping the discount is still an over-refund (here also above the invoice total, JOF-STA-005).
    assert.deepEqual(sta(validate(part(2, 2.5, 0), { original: cable, previousReturns: [first] })), ['JOF-STA-010', 'JOF-STA-005']);
    assert.deepEqual(sta(validate(part(2, 2.5, 0.05), { original: cable, previousReturns: [first] })), ['JOF-STA-010']);
  });

  it('measures a whole returned line against its recorded amount', () => {
    // 2 Widgets for 20 less a discount of 0.002, and a Book that stays sold, so the invoice total has room.
    const two = sampleInvoice({ id: 'INV-W', uuid: ORIGINAL.uuid, issueDate: '2026-12-01', lines: [{ id: 1, name: 'Widget', qty: 2, price: 10, discount: 0.002, taxRate: 0 }, { id: 2, name: 'Book', qty: 1, price: 5, taxRate: 0 }] });
    const ref = { id: 'INV-W', uuid: ORIGINAL.uuid, payable: validate(two).invoice!.payable };
    const widgets = (discount: number) => sampleCreditNote(ref, { id: 'R1', uuid: '00000000-0000-4000-8000-000000000001', issueDate: '2026-12-02', lines: [{ id: 1, name: 'Widget', qty: 2, price: 10, discount, taxRate: 0 }] });
    const r = validate(widgets(0), { original: two });
    assert.deepEqual(sta(r), ['JOF-STA-010']);
    assert.match(r.findings[0]!.message, /2 returned for 20 before tax, but 2 of the 2 sold came to 19\.998/);
    assert.deepEqual(sta(validate(widgets(0.002), { original: two })), []);
  });

  it('holds a return to its own share while units of the line are left', () => {
    // 3 Pens at 10 with a line discount of 3: 9 each before tax. Zero-rated, so only the split is measured.
    const pens = sampleInvoice({ id: 'INV-P', uuid: ORIGINAL.uuid, issueDate: '2026-12-01', lines: [{ id: 1, name: 'Pen', qty: 3, price: 10, discount: 3, taxRate: 0 }] });
    const ref = { id: 'INV-P', uuid: ORIGINAL.uuid, payable: validate(pens).invoice!.payable };
    const pen = (n: number, discount: number) => sampleCreditNote(ref, { id: `R${n}`, uuid: `00000000-0000-4000-8000-00000000000${n}`, issueDate: '2026-12-02', lines: [{ id: 1, name: 'Pen', qty: 1, price: 10, discount, taxRate: 0 }] });
    const under = pen(1, 2); // refunds 8, less than its 9
    assert.deepEqual(sta(validate(under, { original: pens })), []);
    // 8 + 10 = 18 is within the 18 for two Pens, but this Pen alone came to 9 and one Pen is still left.
    const r = validate(pen(2, 0), { original: pens, previousReturns: [under] });
    assert.deepEqual(sta(r), ['JOF-STA-010']);
    assert.match(r.findings[0]!.message, /1 returned for 10 before tax, but 1 of the 3 sold came to 9 on the original/);
    // The last Pen may take the balance, so all three returns add up to the invoice: 8 + 9 + 10 = 27.
    const fair = pen(2, 1);
    assert.deepEqual(sta(validate(fair, { original: pens, previousReturns: [under] })), []);
    assert.deepEqual(sta(validate(pen(3, 0), { original: pens, previousReturns: [under, fair] })), []);
  });

  it('leaves a different unit price to JOF-STA-009 alone', () => {
    assert.deepEqual(sta(validate(returnOf(1, [{ ...BOOK, price: 4 }]), { original })), ['JOF-STA-009']);
  });

  it('accepts uneven splits that round to the fils', () => {
    // A discount of 0.1 over 3 Pens: 0.033 + 0.033 + 0.034, so the first two each refund a little
    // over a third. Zero-rated, so only the discount split is measured.
    const thirds = sampleInvoice({ id: 'INV-3', uuid: ORIGINAL.uuid, issueDate: '2026-12-01', lines: [{ id: 1, name: 'Pen', qty: 3, price: 1, discount: 0.1, taxRate: 0 }] });
    const ref = { id: 'INV-3', uuid: ORIGINAL.uuid, payable: validate(thirds).invoice!.payable };
    const part = (n: number, discount: number) => sampleCreditNote(ref, { id: `R${n}`, uuid: `00000000-0000-4000-8000-00000000000${n}`, issueDate: '2026-12-02', lines: [{ id: 1, name: 'Pen', qty: 1, price: 1, discount, taxRate: 0 }] });
    const [a, b, c] = [part(1, 0.033), part(2, 0.033), part(3, 0.034)];
    assert.deepEqual(sta(validate(a, { original: thirds })), []);
    assert.deepEqual(sta(validate(b, { original: thirds, previousReturns: [a] })), []);
    assert.deepEqual(sta(validate(c, { original: thirds, previousReturns: [a, b] })), []);
  });

  it('flags a reference to another invoice, naming the original UUID', () => {
    const other = sampleCreditNote({ ...ORIGINAL, uuid: '11111111-2222-4333-8444-555555555555' }, { lines: [WIDGET] });
    const r = validate(other, { original });
    assert.deepEqual(sta(r), ['JOF-STA-003']);
    assert.match(r.findings[0]!.message, new RegExp(ORIGINAL.uuid));
  });

  it('flags a reference with the wrong number or total', () => {
    const wrongTotal = sampleCreditNote({ ...ORIGINAL, payable: ORIGINAL.payable + 1 }, { lines: [WIDGET] });
    assert.deepEqual(sta(validate(wrongTotal, { original })), ['JOF-STA-004']);
  });

  it('flags a return with different payment terms from the original', () => {
    const receivable = returnOf(1, [WIDGET], { paymentTerms: 'receivable', customer: { scheme: 'TN', id: '87654321', name: 'Example Customer LLC' } });
    assert.deepEqual(sta(validate(receivable, { original })), ['JOF-STA-007']);
  });

  it('flags a return dated before the original', () => {
    assert.deepEqual(sta(validate(returnOf(1, [WIDGET], { issueDate: '2026-11-30' }), { original })), ['JOF-STA-008']);
  });

  it('flags return lines that do not match the original', () => {
    const renumbered = returnOf(1, [{ ...BOOK, id: 1 }]);
    assert.deepEqual(sta(validate(renumbered, { original })), ['JOF-STA-009']);
    const missing = returnOf(2, [{ ...BOOK, id: 7 }]);
    assert.match(validate(missing, { original }).findings[0]!.message, /has no line 7 on the original/);
  });

  it('reads the original and earlier returns as request bodies or base64', () => {
    const first = returnOf(1);
    const r = validate(returnOf(2, [BOOK]), {
      original: toRequestBody(original),
      previousReturns: [Buffer.from(first, 'utf8').toString('base64')],
    });
    assert.deepEqual(r.findings, []);
  });

  it('leaves the report alone when no context is given', () => {
    assert.equal(validate(returnOf(1)).checkedAgainst, undefined);
  });

  it('returns the plain report when the return itself cannot be read', () => {
    const r = validate('<Invoice', { original });
    assert.equal(r.ok, false);
    assert.equal(r.checkedAgainst, undefined);
  });

  it('rejects a context it cannot use', () => {
    throwsCode(() => validate(returnOf(1), { original: 'not xml at all' }), 'original-unreadable');
    throwsCode(() => validate(returnOf(1), { original: returnOf(9) }), 'original-not-invoice');
    throwsCode(() => validate(returnOf(2), { original, previousReturns: [returnOf(1), '<x'] }), 'previous-unreadable', 1);
    throwsCode(() => validate(returnOf(2), { original, previousReturns: [original] }), 'previous-not-return', 0);
    const elsewhere = sampleCreditNote({ ...ORIGINAL, uuid: '11111111-2222-4333-8444-555555555555' }, { lines: [WIDGET] });
    throwsCode(() => validate(returnOf(2), { original, previousReturns: [elsewhere] }), 'previous-other-invoice', 0);
    // A missing quantity would make the quantity rules pass silently, so the document is refused.
    const noQuantity = (xml: string) => xml.replace(/<cbc:InvoicedQuantity[^>]*>[^<]*<\/cbc:InvoicedQuantity>/, '');
    throwsCode(() => validate(returnOf(1), { original: noQuantity(original) }), 'original-unreadable');
    throwsCode(() => validate(returnOf(2), { original, previousReturns: [noQuantity(returnOf(1))] }), 'previous-unreadable', 0);
    assert.notEqual(noQuantity(original), original);
    throwsCode(() => validate(original, { original }), 'not-a-return');
    throwsCode(() => validate(original, { original: 'not xml at all' }), 'not-a-return');
  });
});
