import crypto from "node:crypto";

function safeEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies a plaintext password against a Node.js `crypto.scryptSync` hash.
 * Supports common HRIS Firestore formats:
 *   - `<salt>:<hexOrBase64Hash>`
 *   - `<salt>$<hexOrBase64Hash>`
 *   - `scrypt$<salt>$<hash>` or `$scrypt$N$r$p$<salt>$<hash>`
 */
export function verifyScryptPassword(
  plainPassword: string,
  storedValue: string | null | undefined
): boolean {
  if (!plainPassword || !storedValue || typeof storedValue !== "string") {
    return false;
  }

  const trimmed = storedValue.trim();

  // Format: $scrypt$N$r$p$salt$hash
  if (trimmed.startsWith("$scrypt$")) {
    const parts = trimmed.split("$").filter(Boolean);
    if (parts.length === 6) {
      const N = Number(parts[1]) || 16384;
      const r = Number(parts[2]) || 8;
      const p = Number(parts[3]) || 1;
      const salt = parts[4];
      const expected = parts[5];
      return verifyWithParams(plainPassword, salt, expected, { N, r, p });
    }
  }

  // Format: scrypt$salt$hash or scrypt:salt:hash
  if (trimmed.startsWith("scrypt$") || trimmed.startsWith("scrypt:")) {
    const sep = trimmed.startsWith("scrypt$") ? "$" : ":";
    const parts = trimmed.split(sep);
    if (parts.length === 3) {
      return verifyWithParams(plainPassword, parts[1], parts[2]);
    }
  }

  // Format: salt:hash (standard Node scryptSync format)
  if (trimmed.includes(":")) {
    const idx = trimmed.indexOf(":");
    const salt = trimmed.slice(0, idx);
    const hash = trimmed.slice(idx + 1);
    if (salt && hash) {
      return verifyWithParams(plainPassword, salt, hash);
    }
  }

  // Format: salt$hash
  if (trimmed.includes("$")) {
    const idx = trimmed.indexOf("$");
    const salt = trimmed.slice(0, idx);
    const hash = trimmed.slice(idx + 1);
    if (salt && hash) {
      return verifyWithParams(plainPassword, salt, hash);
    }
  }

  return false;
}

function verifyWithParams(
  password: string,
  salt: string,
  expectedHash: string,
  options?: { N?: number; r?: number; p?: number }
): boolean {
  const isHex = /^[0-9a-f]+$/i.test(expectedHash) && expectedHash.length % 2 === 0;
  const encodings: Array<{ encoding: "hex" | "base64"; buf: Buffer }> = [];

  if (isHex) {
    const buf = Buffer.from(expectedHash, "hex");
    if (buf.length >= 16) encodings.push({ encoding: "hex", buf });
  }

  try {
    const b64Buf = Buffer.from(expectedHash, "base64");
    if (b64Buf.length >= 16) encodings.push({ encoding: "base64", buf: b64Buf });
  } catch {
    // ignore invalid base64
  }

  const scryptOpts: crypto.ScryptOptions = {
    N: options?.N ?? 16384,
    r: options?.r ?? 8,
    p: options?.p ?? 1,
    maxmem: 64 * 1024 * 1024,
  };

  for (const { buf } of encodings) {
    const keyLen = buf.length;
    try {
      const derivedStringSalt = crypto.scryptSync(password, salt, keyLen, scryptOpts);
      if (safeEqual(derivedStringSalt, buf)) return true;

      if (/^[0-9a-f]+$/i.test(salt) && salt.length % 2 === 0) {
        const derivedHexSalt = crypto.scryptSync(
          password,
          Buffer.from(salt, "hex"),
          keyLen,
          scryptOpts
        );
        if (safeEqual(derivedHexSalt, buf)) return true;
      }
    } catch {
      // continue trying next candidate format
    }
  }

  return false;
}
