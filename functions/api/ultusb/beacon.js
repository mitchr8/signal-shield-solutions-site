// Cloudflare Pages Function: /api/ultusb/beacon
// Test-only lab preview endpoint (modernized).
// - Explicit Cloudflare branch preview host only, HTTPS only (fail-closed)
// - POST only, strict application/json only
// - Streaming body cutoff at 2 KiB (2048 bytes)
// - Strict schema: { mediaId: "<synthetic lab id>", utc: "<ISO UTC>" }
// - Explicitly rejects legacy `machine` field (zero machine data)
// - Never logs, echoes, or persists payloads; no CORS headers.

import {
  MAX_BODY_BYTES,
  cancelBodyQuietly,
  enforcePreviewGate,
  isValidIsoUtc,
  isValidJsonContentType,
  jsonResponse,
  readBoundedUtf8Body,
} from '../../../lib/ultusb/http.js';

export { MAX_BODY_BYTES };

const LAB_MEDIA_ID_RE = /^LAB-[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/;
const ALLOWED_SYNTHETIC_HEX_IDS = new Set(['000000000001', '000000000002']);

function isAllowedPreviewMediaId(mediaId) {
  return LAB_MEDIA_ID_RE.test(mediaId) || ALLOWED_SYNTHETIC_HEX_IDS.has(mediaId);
}

function validateBeaconPayload(payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return { ok: false, status: 400, error: 'invalid_schema' };
  }

  if (Object.hasOwn(payload, 'machine')) {
    return { ok: false, status: 400, error: 'machine_field_forbidden' };
  }

  const keys = Object.keys(payload);
  if (
    keys.length !== 2 ||
    !Object.hasOwn(payload, 'mediaId') ||
    !Object.hasOwn(payload, 'utc')
  ) {
    return { ok: false, status: 400, error: 'invalid_schema' };
  }

  const { mediaId, utc } = payload;
  if (typeof mediaId !== 'string' || typeof utc !== 'string') {
    return { ok: false, status: 400, error: 'invalid_field_types' };
  }

  if (!isAllowedPreviewMediaId(mediaId)) {
    return { ok: false, status: 400, error: 'invalid_media_id' };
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
    return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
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

  // Accepted synthetic lab data: constant response, never echoes/logs/persists.
  return jsonResponse({ ok: true, status: 'accepted' }, 200);
}

/**
 * Catch-all Cloudflare Pages Function handler so disallowed HTTP methods
 * never fall through to static assets or SPA fallback routes.
 */
export async function onRequest(context) {
  return handleBeaconRequest(context.request, context.env);
}
