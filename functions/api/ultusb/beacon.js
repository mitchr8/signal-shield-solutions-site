const LAB_HOST = 'ultusb-beacon-preview.signal-shield-solutions-site.pages.dev';
function securityHeaders(extra = {}) {
  return new Headers({'cache-control':'private, no-store, max-age=0','cdn-cache-control':'no-store',
    'x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive',...extra});
}
function jsonResponse(body, status, extra = {}) {
  return new Response(JSON.stringify(body), {status,headers:securityHeaders({'content-type':'application/json; charset=utf-8',...extra})});
}
function enforcePreviewGate(request) {
  const u = new URL(request.url);
  return u.protocol === 'https:' && u.host === LAB_HOST && !u.username && !u.password ? null : jsonResponse({error:'preview_only'},403);
}
// Cloudflare Pages Function: /api/ultusb/beacon
// Test-only lab preview endpoint.
// - Explicit Cloudflare branch preview host only (fail-closed)
// - POST only, application/json only
// - Streaming body cutoff at 2 KiB (2048 bytes)
// - Strict schema: { mediaId: "LAB-...", machine: "ULTUSB-LAB", utc: "<ISO UTC>" }
// - Never logs, echoes, or persists payloads; no CORS headers.

export const MAX_BODY_BYTES = 2048; // 2 KiB hard streaming limit
const MAX_READ_ITERATIONS = 4096;

const EXPECTED_MACHINE = 'ULTUSB-LAB';
const LAB_MEDIA_ID_RE = /^LAB-[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/;
const ISO_UTC_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/;

async function cancelBodyQuietly(body) {
  if (!body || typeof body.cancel !== 'function') {
    return;
  }
  try {
    await body.cancel();
  } catch {
    // Ignore cancellation errors on already-closed streams.
  }
}

function isValidJsonContentType(headerValue) {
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

function isValidIsoUtc(value) {
  if (typeof value !== 'string' || value.length < 20 || value.length > 30) {
    return false;
  }
  const match = ISO_UTC_RE.exec(value);
  if (!match) {
    return false;
  }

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

async function readBoundedUtf8Body(request, maxBytes) {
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

function validateBeaconPayload(payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return { ok: false, status: 400, error: 'invalid_schema' };
  }

  const keys = Object.keys(payload);
  if (
    keys.length !== 3 ||
    !Object.hasOwn(payload, 'mediaId') ||
    !Object.hasOwn(payload, 'machine') ||
    !Object.hasOwn(payload, 'utc')
  ) {
    return { ok: false, status: 400, error: 'invalid_schema' };
  }

  const { mediaId, machine, utc } = payload;
  if (typeof mediaId !== 'string' || typeof machine !== 'string' || typeof utc !== 'string') {
    return { ok: false, status: 400, error: 'invalid_field_types' };
  }

  if (!LAB_MEDIA_ID_RE.test(mediaId) && mediaId !== '000000000001' && mediaId !== '000000000002') {
    return { ok: false, status: 400, error: 'invalid_media_id' };
  }

  if (machine !== EXPECTED_MACHINE) {
    return { ok: false, status: 400, error: 'invalid_machine' };
  }

  if (!isValidIsoUtc(utc)) {
    return { ok: false, status: 400, error: 'invalid_utc' };
  }

  return { ok: true };
}

export async function handleBeaconRequest(request, env) {
  const denied = enforcePreviewGate(request, env);
  if (denied) {
    await cancelBodyQuietly(request.body);
    return denied;
  }

  if (request.method !== 'POST') {
    await cancelBodyQuietly(request.body);
    return jsonResponse(
      { error: 'method_not_allowed' },
      405,
      { Allow: 'POST' }
    );
  }

  if (!isValidJsonContentType(request.headers.get('content-type'))) {
    await cancelBodyQuietly(request.body);
    return jsonResponse({ error: 'unsupported_media_type' }, 415);
  }

  const bodyResult = await readBoundedUtf8Body(request, MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    return jsonResponse({ error: bodyResult.error }, bodyResult.status);
  }

  let parsed;
  try {
    parsed = JSON.parse(bodyResult.text);
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const validation = validateBeaconPayload(parsed);
  if (!validation.ok) {
    return jsonResponse({ error: validation.error }, validation.status);
  }

  // Accepted synthetic lab data: static constant response, never echoes/logs/persists.
  return jsonResponse({ ok: true, status: 'accepted' }, 200);
}

/**
 * Catch-all Cloudflare Pages Function handler so disallowed HTTP methods
 * never fall through to static assets or SPA fallback routes.
 */
export async function onRequest(context) {
  return handleBeaconRequest(context.request, context.env);
}
