// Minimal browser stand-in for Node's Buffer: only from(string, 'utf8' | 'base64') and toString('utf8' | 'base64').
type Encoding = 'utf8' | 'base64';

const CHUNK = 0x8000;

function bytesToBinary(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += CHUNK) out += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return out;
}

function base64ToBytes(s: string): Uint8Array {
  // Matches Node for standard-alphabet base64 (what the validator lets through): whitespace and padding are
  // ignored and missing padding is tolerated. Unlike Node, URL-safe '-'/'_' are dropped, not decoded.
  let clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  if (clean.length % 4 === 1) clean = clean.slice(0, -1);
  while (clean.length % 4 !== 0) clean += '=';
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function checkEncoding(encoding: string): void {
  // Fail loudly rather than silently treating another encoding (hex, latin1…) as UTF-8.
  if (encoding !== 'utf8' && encoding !== 'base64') throw new Error(`Buffer shim: unsupported encoding "${encoding}"`);
}

class ShimBuffer {
  readonly bytes: Uint8Array;
  private constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  static from(value: string, encoding: Encoding = 'utf8'): ShimBuffer {
    checkEncoding(encoding);
    return new ShimBuffer(encoding === 'base64' ? base64ToBytes(value) : new TextEncoder().encode(value));
  }

  toString(encoding: Encoding = 'utf8'): string {
    checkEncoding(encoding);
    return encoding === 'base64' ? btoa(bytesToBinary(this.bytes)) : new TextDecoder('utf-8', { ignoreBOM: true }).decode(this.bytes);
  }
}

export { ShimBuffer as Buffer };
