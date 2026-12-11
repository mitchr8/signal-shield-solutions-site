// Byte-exact canonical JSON serializer and VERIFY-ONLY WebCrypto helpers
// matching UltusbLicense.ps1 (ConvertTo-UltusbCanonicalJson + RSA-2048 PKCS#1 v1.5 SHA-256).
//
// SECURITY INVARIANT: This module contains NO signing code and NO private-key support.

const RSA_2048_SIGNATURE_BYTES = 256;
const NONCE_128_B64URL_RE = /^[A-Za-z0-9_-]{21}[AQgw]$/;
const ALL_ZERO_NONCE_128 = 'AAAAAAAAAAAAAAAAAAAAAA';

function escapeCanonicalString(str) {
  let out = '"';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code === 0x22) {
      out += '\\"';
    } else if (code === 0x5c) {
      out += '\\\\';
    } else if (code === 0x08) {
      out += '\\b';
    } else if (code === 0x0c) {
      out += '\\f';
    } else if (code === 0x0a) {
      out += '\\n';
    } else if (code === 0x0d) {
      out += '\\r';
    } else if (code === 0x09) {
      out += '\\t';
    } else if (code < 0x20 || code >= 0x7f) {
      out += '\\u' + code.toString(16).padStart(4, '0');
    } else {
      out += str[i];
    }
  }
  out += '"';
  return out;
}

/**
 * Produces ULTUSB canonical JSON:
 * - Object keys sorted ordinal (UTF-16 code unit order, matching .NET StringComparer.Ordinal)
 * - No whitespace
 * - ASCII-only (\uXXXX escapes for control chars and >= 0x7F)
 */
export function toUltusbCanonicalJson(value) {
  if (value === null) {
    return 'null';
  }
  const t = typeof value;
  if (t === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (t === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError('Non-finite numbers are not allowed in canonical JSON');
    }
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (t === 'string') {
    return escapeCanonicalString(value);
  }
  if (Array.isArray(value)) {
    const parts = [];
    for (let i = 0; i < value.length; i += 1) {
      parts.push(toUltusbCanonicalJson(value[i]));
    }
    return '[' + parts.join(',') + ']';
  }
  if (t === 'object') {
    const keys = Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const parts = [];
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      const v = value[k];
      if (v === undefined) {
        throw new TypeError(`Undefined property value for key "${k}"`);
      }
      parts.push(escapeCanonicalString(k) + ':' + toUltusbCanonicalJson(v));
    }
    return '{' + parts.join(',') + '}';
  }
  throw new TypeError(`Unsupported type in canonical JSON: ${t}`);
}

/** Removes top-level `signature` field and returns canonical JSON string. */
export function toUltusbSigningJson(payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new TypeError('Signing payload must be a plain JSON object');
  }
  const stripped = {};
  for (const key of Object.keys(payload)) {
    if (key !== 'signature') {
      stripped[key] = payload[key];
    }
  }
  return toUltusbCanonicalJson(stripped);
}

/** Returns UTF-8 (ASCII) bytes to be signed/verified. */
export function toUltusbSigningBytes(payload) {
  return new TextEncoder().encode(toUltusbSigningJson(payload));
}

export function base64ToBytes(b64) {
  if (typeof b64 !== 'string' || b64.length === 0 || b64.length % 4 !== 0) {
    throw new TypeError('Invalid base64');
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) {
    throw new TypeError('Invalid base64 characters');
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Validates canonical unpadded 128-bit base64url nonce (16 random bytes -> 22 chars).
 * Trailing 4 pad bits of the 22nd char must be 0, restricting char 22 to [AQgw].
 * Rejects all-zero nonces.
 */
export function isValidNonce128Base64Url(value) {
  if (typeof value !== 'string' || !NONCE_128_B64URL_RE.test(value)) {
    return false;
  }
  if (value === ALL_ZERO_NONCE_128) {
    return false;
  }
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==';
  try {
    const bytes = base64ToBytes(padded);
    return bytes.byteLength === 16;
  } catch {
    return false;
  }
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const arr = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < arr.length; i += 1) {
    hex += arr[i].toString(16).padStart(2, '0');
  }
  return hex;
}

const importedKeyCache = new Map();

function spkiPemToDerBytes(pem) {
  if (typeof pem !== 'string') {
    throw new TypeError('Public key PEM must be a string');
  }
  const trimmed = pem.trim();
  if (
    !trimmed.startsWith('-----BEGIN PUBLIC KEY-----') ||
    !trimmed.endsWith('-----END PUBLIC KEY-----')
  ) {
    throw new TypeError('Expected SPKI PUBLIC KEY PEM');
  }
  const body = trimmed
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  return base64ToBytes(body);
}

async function importRsaVerifyKey(spkiPem) {
  let cached = importedKeyCache.get(spkiPem);
  if (!cached) {
    const der = spkiPemToDerBytes(spkiPem);
    cached = globalThis.crypto.subtle.importKey(
      'spki',
      der,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    if (importedKeyCache.size > 32) {
      importedKeyCache.clear();
    }
    importedKeyCache.set(spkiPem, cached);
  }
  return cached;
}

/**
 * Verifies an ULTUSB signed JSON object (activation, policy, or revoked)
 * using RSASSA-PKCS1-v1_5 / SHA-256 over canonical JSON without `signature`.
 */
export async function verifyUltusbSignature(payload, spkiPem) {
  if (
    typeof payload !== 'object' ||
    payload === null ||
    Array.isArray(payload) ||
    typeof payload.signature !== 'string' ||
    typeof spkiPem !== 'string' ||
    spkiPem.length === 0
  ) {
    return false;
  }

  let sigBytes;
  try {
    sigBytes = base64ToBytes(payload.signature);
  } catch {
    return false;
  }

  // Enforce RSA-2048 signature size (256 bytes)
  if (sigBytes.byteLength !== RSA_2048_SIGNATURE_BYTES) {
    return false;
  }

  let signingBytes;
  try {
    signingBytes = toUltusbSigningBytes(payload);
  } catch {
    return false;
  }

  try {
    const cryptoKey = await importRsaVerifyKey(spkiPem);
    return await globalThis.crypto.subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5' },
      cryptoKey,
      sigBytes,
      signingBytes
    );
  } catch {
    return false;
  }
}
