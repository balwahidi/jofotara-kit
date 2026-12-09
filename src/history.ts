import { EPS, finding, near } from './finding.ts';
import type { Finding, InvoiceSummary } from './validate.ts';

/** Sums of decimal amounts and quantities, without float noise like 31.200000000000003. */
const fmt = (n: number) => String(Math.round(n * 1e6) / 1e6);

/**
 * The JOF-STA rules: checks that need documents accepted earlier. `history` is every document already
 * accepted (the mock's store, or an original invoice and the returns issued against it).
 * `notAnInvoice` words the JOF-STA-003 message when the referenced invoice is not in `history`.
 */
export function checkHistory(
  s: InvoiceSummary,
  history: readonly InvoiceSummary[],
  notAnInvoice: (uuid: string) => string,
): Finding[] {
  const out: Finding[] = [];
  if (history.some((x) => x.uuid === s.uuid)) out.push(finding('JOF-STA-001', `Document "${s.id}" / ${s.uuid} was already accepted.`));
  const sameNumber = history.find((x) => x.id === s.id && x.uuid !== s.uuid);
  if (sameNumber) out.push(finding('JOF-STA-002', `Invoice number "${s.id}" was already accepted with UUID ${sameNumber.uuid}.`));
  const ref = s.billingReference;
  if (!ref) return out;
  const orig = history.find((x) => x.uuid === ref.uuid);
  if (!orig || orig.kind !== 'invoice') {
    out.push(finding('JOF-STA-003', notAnInvoice(ref.uuid)));
    return out;
  }
  if (orig.id !== ref.id || !near(orig.payable, ref.total)) {
    out.push(finding('JOF-STA-004', `Original is "${orig.id}" / ${orig.payable}; reference says "${ref.id}" / ${ref.total}.`));
  }
  if (orig.typeName !== s.typeName) {
    out.push(finding('JOF-STA-007', `Original "${orig.id}" is name="${orig.typeName}"; this return is name="${s.typeName}".`));
  }
  if (s.issueDate < orig.issueDate) out.push(finding('JOF-STA-008', `Return dated ${s.issueDate}, original dated ${orig.issueDate}.`));

  // A resubmitted return is already JOF-STA-001; it must not also count against itself.
  const priorReturns = history.filter((x) => x.billingReference?.uuid === ref.uuid && x.uuid !== s.uuid);
  for (const line of s.lines) {
    const o = orig.lines.find((l) => l.id === line.id);
    if (!o) {
      out.push(finding('JOF-STA-009', `Return line ${line.id} ("${line.name}") has no line ${line.id} on the original invoice.`));
      continue;
    }
    const diffs = [
      o.name !== line.name && `name "${line.name}" vs "${o.name}"`,
      !near(o.price, line.price) && `price ${line.price} vs ${o.price}`,
      (o.category !== line.category || o.rate !== line.rate) && `tax ${line.category} ${line.rate}% vs ${o.category} ${o.rate}%`,
    ].filter(Boolean);
    if (diffs.length) out.push(finding('JOF-STA-009', `Return line ${line.id}: ${diffs.join(', ')} (original values required).`));
    const priorLines = priorReturns.flatMap((r) => r.lines).filter((l) => l.id === line.id);
    const before = priorLines.reduce((t, l) => t + l.quantity, 0);
    // A returned unit is worth what it cost on the original line, net of its share of the line
    // discount; across all returns of the line, the refund may not outgrow that share. A different
    // unit price is already JOF-STA-009, so only same-price lines are measured here.
    if (o.quantity > 0 && near(o.price, line.price)) {
      const returned = before + line.quantity;
      const net = priorLines.reduce((t, l) => t + l.extension, 0) + line.extension;
      const share = (o.extension * returned) / o.quantity;
      const own = (o.extension * line.quantity) / o.quantity;
      // Rounding to the fils: each return rounds its gross and its discount share (up to 1 fils). A
      // part of the line is also measured against a share of the original's rounded amount (up to
      // 1 fils for the line, so its share of that); the whole line is measured against the amount itself.
      const partial = returned < o.quantity - 1e-9;
      const over = (amount: number, cap: number, returns: number, qty: number) =>
        amount > cap + EPS * (returns + (partial ? qty / o.quantity : 0)) + 1e-6 * Math.abs(cap);
      const said = (qty: number, amount: number, cap: number) =>
        `Line ${line.id} ("${o.name}"): ${fmt(qty)} returned for ${fmt(amount)} before tax, but ${fmt(qty)} of the ${fmt(o.quantity)} sold came to ${fmt(cap)} on the original.`;
      // While units of the line are left, this return is held to its own share, so an earlier
      // return that refunded too little cannot make room for this one. The last return of a line
      // may take the balance, so that all returns add up to the original.
      if (partial && over(line.extension, own, 1, line.quantity)) out.push(finding('JOF-STA-010', said(line.quantity, line.extension, own)));
      else if (over(net, share, priorLines.length + 1, returned)) out.push(finding('JOF-STA-010', said(returned, net, share)));
    }
    if (before + line.quantity > o.quantity + 1e-9) {
      out.push(finding('JOF-STA-005', `Line ${line.id} ("${o.name}"): returning ${fmt(line.quantity)} after ${fmt(before)} already returned, but only ${fmt(o.quantity)} ${o.quantity === 1 ? 'was' : 'were'} sold.`));
    }
  }
  const returned = priorReturns.reduce((t, x) => t + x.payable, 0);
  const lineOverReturn = out.some((f) => f.rule === 'JOF-STA-005');
  if (!lineOverReturn && returned + s.payable > orig.payable + EPS) {
    out.push(finding('JOF-STA-005', `Returns would total ${fmt(returned + s.payable)} against an original total of ${fmt(orig.payable)} (${fmt(returned)} already returned).`));
  }
  return out;
}
