/**
 * Minimal ESC/POS encoder: turns the receipt's monospaced text into the byte
 * stream a thermal printer understands (init, code page, text, feed, cut).
 */
const ESC = 0x1b;
const GS = 0x1d;

export function encodeReceipt(text: string): number[] {
  const bytes: number[] = [];
  bytes.push(ESC, 0x40); // ESC @ — initialize
  bytes.push(ESC, 0x74, 16); // ESC t 16 — code page WPC1252 (Western European + €)

  for (const line of text.split('\n')) {
    for (const ch of line) {
      const c = ch.charCodeAt(0);
      if (c === 0x20ac) bytes.push(0x80); // € in CP1252
      else if (c < 0x100) bytes.push(c); // Latin-1 range maps 1:1 in CP1252
      else bytes.push(0x3f); // unsupported -> '?'
    }
    bytes.push(0x0a); // line feed
  }

  bytes.push(0x0a, 0x0a, 0x0a); // feed before cut
  bytes.push(GS, 0x56, 66, 0); // GS V 66 0 — partial cut
  return bytes;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64-encode raw bytes (so we can hand them to the TCP socket). */
export function bytesToBase64(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)];
    out += b1 === undefined ? '=' : B64[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)];
    out += b2 === undefined ? '=' : B64[b2 & 63];
  }
  return out;
}
