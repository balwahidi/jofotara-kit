import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildCreditNote, buildInvoice } from '../src/build.ts';
import { validate } from '../src/validate.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
// Plain output whatever the terminal: `node --test` sets FORCE_COLOR for its tests when run in a
// colour terminal, and the CLI would pass it on to styleText.
const { FORCE_COLOR: _, ...env } = { ...process.env, NO_COLOR: '1' };
const run = (args: string[], input?: string) => {
  const r = spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8', env });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};
const dir = mkdtempSync(join(tmpdir(), 'jofotara-kit-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const seller = { taxNumber: '11223344', name: 'Example Trading LLC', incomeSourceSequence: '7654321' };
const invoice = { id: 'INV-1', icv: 1, issueDate: '2026-09-27', seller, lines: [{ name: 'Widget', quantity: 3, unitPrice: 10, taxRate: 16 }] };

describe('cli build', () => {
  it('builds an invoice from a JSON file, and a return that names the original by path', () => {
    writeFileSync(join(dir, 'invoice.json'), JSON.stringify(invoice));
    const inv = run(['build', join(dir, 'invoice.json')]);
    assert.equal(inv.status, 0, inv.stderr);
    assert.equal(validate(inv.stdout).ok, true);
    writeFileSync(join(dir, 'INV-1.xml'), inv.stdout);

    writeFileSync(join(dir, 'return.json'), JSON.stringify({ type: 'credit-note', original: 'INV-1.xml', lines: [{ lineId: 1, quantity: 1 }], reason: 'Return', id: 'RET-1', icv: 2, issueDate: '2026-09-27' }));
    const ret = run(['build', join(dir, 'return.json'), '--json']);
    assert.equal(ret.status, 0, ret.stderr);
    const { xml, body, document } = JSON.parse(ret.stdout);
    assert.equal(validate(xml).ok, true);
    assert.ok(JSON.parse(body).invoice);
    assert.equal(document.billingReference.id, 'INV-1');
  });

  it('reads JSON from stdin and prints the request body', () => {
    const r = run(['build', '--body'], JSON.stringify(invoice));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(validate(r.stdout.trim()).ok, true);
  });

  it('exits 1 with the rule id on input that cannot build, and 2 on unreadable JSON', () => {
    const bad = run(['build'], JSON.stringify({ ...invoice, lines: [{ name: 'Widget', quantity: 1, unitPrice: 1, taxRate: 6 }] }));
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /JOF-LIN-009/);
    assert.equal(run(['build'], '{not json').status, 2);
  });
});

describe('cli validate against an original', () => {
  const invoiceXml = buildInvoice(invoice).xml;
  const returnOf = (n: number) => buildCreditNote({ original: invoiceXml, lines: [{ lineId: 1, quantity: 2 }], reason: 'Return', id: `RET-${n}`, icv: 1 + n, issueDate: '2026-09-27' }).xml;
  const files = { inv: join(dir, 'ctx-inv.xml'), r1: join(dir, 'ctx-r1.xml'), r2: join(dir, 'ctx-r2.xml') };
  writeFileSync(files.inv, invoiceXml);
  writeFileSync(files.r1, returnOf(1));
  writeFileSync(files.r2, returnOf(2));

  it('passes a return against its original and says so', () => {
    const r = run(['validate', files.r1, '--original', files.inv]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /checked against original INV-1\n/);
    const json = run(['validate', files.r1, '--original', files.inv, '--json']);
    assert.deepEqual(JSON.parse(json.stdout)[0].checkedAgainst.original.id, 'INV-1');
  });

  it('exits 1 with JOF-STA-005 when earlier returns already used the quantity', () => {
    const r = run(['validate', files.r2, '--original', files.inv, '--previous', files.r1]);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /JOF-STA-005/);
    assert.match(r.stdout, /and 1 earlier return$/m);
  });

  it('exits 2 on a context that cannot be used', () => {
    const notReturn = run(['validate', files.inv, '--original', files.inv]);
    assert.equal(notReturn.status, 2);
    assert.match(notReturn.stderr, /ctx-inv\.xml: Only a return/);
    const swapped = run(['validate', files.r2, '--original', files.r1]);
    assert.equal(swapped.status, 2);
    assert.match(swapped.stderr, /ctx-r1\.xml: The original must be an invoice/);
    assert.equal(run(['validate', files.r2, '--previous', files.r1]).status, 2);
  });

  it('still reports the returns in a batch when one file is not a return', () => {
    const r = run(['validate', files.inv, files.r1, '--original', files.inv, '--json']);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /ctx-inv\.xml: Only a return/);
    const reports = JSON.parse(r.stdout);
    assert.deepEqual(reports.map((x: { file: string }) => x.file), [files.r1]);
    assert.equal(reports[0].checkedAgainst.original.id, 'INV-1');
  });

  it('template --original prints the invoice a return sample was issued against', () => {
    const ret = run(['template', 'credit-note']).stdout;
    const orig = run(['template', 'credit-note', '--original']);
    assert.equal(orig.status, 0);
    assert.deepEqual(validate(ret, { original: orig.stdout }).findings, []);
    assert.ok(JSON.parse(run(['template', 'credit-note', '--original', '--body']).stdout).invoice);
    assert.equal(run(['template', 'invoice', '--original']).status, 2);
  });
});
