// Shared HTTP, preview-host gating, strict JSON Content-Type,
// bounded 2 KiB streaming UTF-8 body reader, and UTC helpers
// for Ultimate USB preview endpoints.
// Preview-only. Never logs, echoes, or persists payloads; no CORS headers.

export const LAB_HOST = 'ultusb-beacon-v2-preview.signal-shield-solutions-site.pages.dev';
export const MAX_BODY_BYTES = 2048; // 2 KiB hard streaming limit
const MAX_READ_ITERATIONS = 4096;

const ISO_UTC_FLEX_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/;
const ISO_UTC_CANONICAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/;

export function securityHeaders(extra = {}) {
  return new Headers({
    'cache-control': 'private, no-store, max-age=0',
    'cdn-cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-robots-tag': 'noindex, nofollow, noarchive',
    ...extra,
  });
}

export function jsonResponse(body, status, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: securityHeaders({
      'content-type': 'application/json; charset=utf-8',
      ...extra,
    }),
  });
}

export function rawJsonResponse(rawJson, status = 200, extra = {}) {
  return new Response(rawJson, {
    status,
    headers: securityHeaders({
      'content-type': 'application/json; charset=utf-8',
      ...extra,
    }),
  });
}

export function enforcePreviewGate(request) {
  let u;
  try {
    u = new URL(request.url);
  } catch {
    return jsonResponse({ error: 'preview_only' }, 403);
  }

  const hostHeader = request.headers.get('host');
  const hostHeaderOk =
    hostHeader === null || hostHeader.trim().toLowerCase() === LAB_HOST;

  const allowed =
    u.protocol === 'https:' &&
    u.host === LAB_HOST &&
    u.port === '' &&
    !u.username &&
    !u.password &&
    hostHeaderOk;

  return allowed ? null : jsonResponse({ error: 'preview_only' }, 403);
}

export async function cancelBodyQuietly(body) {
  if (!body || typeof body.cancel !== 'function') {
    return;
  }
  try {
    await body.cancel();
  } catch {
    // Ignore cancellation errors on already-closed streams.
  }
}

export function isValidJsonContentType(headerValue) {
  if (typeof headerValue !== 'string' || headerValue.length === 0 || headerValue.length > 128) {
    return false;
  }

  const parts = headerValue.split(';').map((part) => part.trim());
  if (parts[0].toLowerCase() !== 'application/json') {
    return false;
  }

  let seenCharset = false;
  for (let i = 1; i < parts.length; i += 1) {
    const param = parts[i];
    if (param.length === 0) {
      return false;
    }
    const eqIndex = param.indexOf('=');
    if (eqIndex <= 0) {
      return false;
    }
    const key = param.slice(0, eqIndex).trim().toLowerCase();
    let val = param.slice(eqIndex + 1).trim();
    if (val.startsWith('"') && val.endsWith('"') && val.length >= 2) {
      val = val.slice(1, -1);
    }
    if (key !== 'charset' || seenCharset || val.toLowerCase() !== 'utf-8') {
      return false;
    }
    seenCharset = true;
  }

  return true;
}

function isValidUtcParts(match) {
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);

  if (year < 1970 || year > 2100) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  if (hour > 23 || minute > 59 || second > 59) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute &&
    date.getUTCSeconds() === second
  );
}

/** Accepts YYYY-MM-DDTHH:MM:SSZ and optional 1..9 fractional digits (for beacon). */
export function isValidIsoUtc(value) {
  if (typeof value !== 'string' || value.length < 20 || value.length > 30) {
    return false;
  }
  const match = ISO_UTC_FLEX_RE.exec(value);
  return match !== null && isValidUtcParts(match);
}

/** Strict canonical ULTUSB timestamp: exact YYYY-MM-DDTHH:MM:SSZ (20 chars). */
export function isValidCanonicalUtc(value) {
  if (typeof value !== 'string' || value.length !== 20) {
    return false;
  }
  const match = ISO_UTC_CANONICAL_RE.exec(value);
  return match !== null && isValidUtcParts(match);
}

export function formatCanonicalUtc(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) {
    throw new TypeError('Invalid timestamp');
  }
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export async function readBoundedUtf8Body(request, maxBytes = MAX_BODY_BYTES) {
  const rawContentLength = request.headers.get('content-length');
  if (rawContentLength !== null) {
    const trimmed = rawContentLength.trim();
    if (!/^\d+$/.test(trimmed)) {
      await cancelBodyQuietly(request.body);
      return { ok: false, status: 400, error: 'invalid_content_length' };
    }
    const declaredBytes = Number(trimmed);
    if (!Number.isSafeInteger(declaredBytes) || declaredBytes > maxBytes) {
      await cancelBodyQuietly(request.body);
      return { ok: false, status: 413, error: 'payload_too_large' };
    }
    if (declaredBytes === 0) {
      await cancelBodyQuietly(request.body);
      return { ok: false, status: 400, error: 'empty_body' };
    }
  }

  if (!request.body) {
    return { ok: false, status: 400, error: 'empty_body' };
  }

  const reader = request.body.getReader();
  const buffer = new Uint8Array(maxBytes);
  let totalBytes = 0;
  let iterations = 0;

  try {
    while (true) {
      iterations += 1;
      if (iterations > MAX_READ_ITERATIONS) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: 'payload_too_large' };
      }

      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!(value instanceof Uint8Array)) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 400, error: 'invalid_body_stream' };
      }
      if (value.byteLength === 0) {
        continue;
      }
      if (totalBytes + value.byteLength > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: 'payload_too_large' };
      }

      buffer.set(value, totalBytes);
      totalBytes += value.byteLength;
    }
  } catch {
    await reader.cancel().catch(() => {});
    return { ok: false, status: 400, error: 'body_read_failed' };
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore lock release errors after cancellation.
    }
  }

  if (totalBytes === 0) {
    return { ok: false, status: 400, error: 'empty_body' };
  }

  let text;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    text = decoder.decode(buffer.subarray(0, totalBytes));
  } catch {
    return { ok: false, status: 400, error: 'invalid_utf8' };
  }

  return { ok: true, text };
}

export function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const encoder = new TextEncoder();
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  const maxLen = Math.max(ab.byteLength, bb.byteLength);
  let diff = ab.byteLength ^ bb.byteLength;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}
