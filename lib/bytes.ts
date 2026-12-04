/**
 * The few Node `Buffer` features the upload code uses (photo checks, EXIF stripping,
 * file-type sniffing), on a plain Uint8Array so it runs in the browser.
 * Import as `import { Bytes as Buffer } from "@/lib/bytes"` and the old code reads the same.
 */
export class ByteArray extends Uint8Array {
  override subarray(begin?: number, end?: number): ByteArray {
    // Typed arrays keep their subclass here, so this is a ByteArray at run time too.
    return super.subarray(begin, end) as ByteArray;
  }

  equals(other: Uint8Array): boolean {
    return this.length === other.length && this.every((b, i) => b === other[i]);
  }

  readUInt16BE(offset: number): number {
    return (this[offset] << 8) | this[offset + 1];
  }

  override toString(encoding: "base64" | "latin1" = "latin1"): string {
    let s = "";
    for (let i = 0; i < this.length; i += 0x8000) s += String.fromCharCode(...super.subarray(i, i + 0x8000));
    return encoding === "base64" ? btoa(s) : s;
  }
}

export type Bytes = ByteArray;

export const Bytes = {
  from(source: ArrayBuffer | ArrayLike<number>): ByteArray {
    return source instanceof ArrayBuffer ? new ByteArray(source) : new ByteArray(Array.from(source));
  },
  concat(parts: Uint8Array[]): ByteArray {
    const out = new ByteArray(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  },
};
