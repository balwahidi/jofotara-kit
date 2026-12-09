import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Buffer as Shim } from '../site/shims/buffer.ts';

const NodeBuffer = globalThis.Buffer;
const samples: Record<string, string> = {
  ascii: '<Invoice>hello & goodbye</Invoice>',
  arabic: 'فاتورة مبيعات نقدية — ارجاع فاتورة دخل',
  bom: '\uFEFF<Invoice/>',
  emoji: 'receipt 🧾 ok 👍🏽',
  empty: '',
  large: '<cbc:Note>بند 🧾 item</cbc:Note>\n'.repeat(60_000),
};

describe('site Buffer shim', () => {
  it('encodes and decodes like Node', () => {
    assert.ok(samples.large.length > 1_500_000);
    for (const [name, s] of Object.entries(samples)) {
      const b64 = NodeBuffer.from(s, 'utf8').toString('base64');
      assert.equal(Shim.from(s, 'utf8').toString('base64'), b64, `${name} encode`);
      assert.equal(Shim.from(b64, 'base64').toString('utf8'), NodeBuffer.from(b64, 'base64').toString('utf8'), `${name} decode`);
      assert.equal(Shim.from(b64, 'base64').toString('utf8'), s, `${name} round trip`);
    }
  });

  it('accepts base64 without padding', () => {
    for (const s of ['a', 'ab', 'abc', 'فا']) {
      const bare = NodeBuffer.from(s).toString('base64').replace(/=+$/, '');
      assert.equal(Shim.from(bare, 'base64').toString('utf8'), NodeBuffer.from(bare, 'base64').toString('utf8'));
      assert.equal(Shim.from(bare, 'base64').toString('utf8'), s);
    }
  });

  it('decodes invalid UTF-8 to U+FFFD like Node', () => {
    for (const bytes of [[0xff], [0xc3], [0x61, 0xe2, 0x82], [0xed, 0xa0, 0x80], [0x3c, 0x80, 0x3e]]) {
      const b64 = NodeBuffer.from(bytes).toString('base64');
      const decoded = Shim.from(b64, 'base64').toString('utf8');
      assert.equal(decoded, NodeBuffer.from(b64, 'base64').toString('utf8'), JSON.stringify(bytes));
      assert.ok(decoded.includes('�'));
    }
  });
});
