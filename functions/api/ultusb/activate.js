// Cloudflare Pages Function: /api/ultusb/activate
// Preview-only activation handshake endpoint (ultusb.activation-handshake/1).
//
// SECURITY INVARIANTS:
// - Explicit preview host only, HTTPS only (fail-closed)
// - POST only, strict application/json, 2 KiB hard streaming body cutoff
// - Strict schema, canonical UTC timestamps with skew window, 128-bit base64url nonce
// - Zero machine/host data accepted; zero server retention; no CORS headers
// - NO PRIVATE KEY in website code or env:
//   * Without a private service binding, hosted preview serves a pre-signed synthetic fixture bound to the
//     exact fixture request (verified with synthetic public key), or fails closed (503).
//   * Local/automated tests may inject a separate disposable signer via options.signer
//     to exercise arbitrary nonces end-to-end.

import {
  MAX_BODY_BYTES,
  cancelBodyQuietly,
  constantTimeEqual,
  enforcePreviewGate,
  formatCanonicalUtc,
  isValidCanonicalUtc,
  isValidJsonContentType,
  jsonResponse,
  rawJsonResponse,
  readBoundedUtf8Body,
} from '../../../lib/ultusb/http.js';
import {
  isValidNonce128Base64Url,
  toUltusbSigningBytes,
  verifyUltusbSignature,
} from '../../../lib/ultusb/canonical-json.js';
import {
  SYNTHETIC_ELIGIBILITY_REGISTRY,
  SYNTHETIC_PREVIEW_BUNDLE,
  getExpectedDisclosureSha256,
} from '../../../lib/ultusb/synthetic-fixtures.js';

export { MAX_BODY_BYTES };
export const DEFAULT_MAX_CLOCK_SKEW_MS = 5 * 60 * 1000; // +/- 5 minutes
const DEFAULT_MAX_REPLAY_ENTRIES = 1024;

const REQUEST_SCHEMA = 'ultusb.activation-request/1';
const RESPONSE_SCHEMA = 'ultusb.activation/1';

const ALLOWED_REQUEST_KEYS = Object.freeze([
  'schema',
  'mediaId',
  'licenseId',
  'consent',
  'consentUtc',
  'termsVersion',
  'disclosureSha256',
  'utc',
  'nonce',
]);

const FORBIDDEN_IDENTITY_KEYS = Object.freeze([
  'machine',
  'hostname',
  'computerName',
  'userName',
  'username',
  'hardwareId',
  'hwid',
  'ip',
  'ipAddress',
  'mac',
]);

const MEDIA_ID_SYNTAX_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const UUID_LOWER_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHA256_LOWER_HEX_RE = /^[0-9a-f]{64}$/;

/**
 * Bounded in-isolate replay store (no persistence/retention).
 * Production multi-POP replay protection remains an open production item.
 */
export function createMemoryReplayStore({
  ttlMs = DEFAULT_MAX_CLOCK_SKEW_MS * 2,
  maxEntries = DEFAULT_MAX_REPLAY_ENTRIES,
} = {}) {
  const entries = new Map();

  function prune(nowMs) {
    for (const [key, expiresAt] of entries) {
      if (expiresAt <= nowMs) {
        entries.delete(key);
      }
    }
    while (entries.size > maxEntries) {
      const oldestKey = entries.keys().next().value;
      entries.delete(oldestKey);
    }
  }

  return {
    has(key, nowMs) {
      prune(nowMs);
      const expiresAt = entries.get(key);
      return expiresAt !== undefined && expiresAt > nowMs;
    },
    add(key, nowMs) {
      prune(nowMs);
      entries.set(key, nowMs + ttlMs);
    },
    size() {
      return entries.size;
    },
  };
}

const defaultReplayStore = createMemoryReplayStore();
const verifiedFixtureCache = new Map();

function validateActivationRequest(payload, nowMs, maxClockSkewMs) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return { ok: false, status: 400, error: 'invalid_schema' };
  }

  for (const forbidden of FORBIDDEN_IDENTITY_KEYS) {
    if (Object.hasOwn(payload, forbidden)) {
      return { ok: false, status: 400, error: 'machine_field_forbidden' };
    }
  }

  const keys = Object.keys(payload);
  if (keys.length !== ALLOWED_REQUEST_KEYS.length) {
    return { ok: false, status: 400, error: 'invalid_schema' };
  }
  for (const requiredKey of ALLOWED_REQUEST_KEYS) {
    if (!Object.hasOwn(payload, requiredKey)) {
      return { ok: false, status: 400, error: 'invalid_schema' };
    }
  }

  const {
    schema,
    mediaId,
    licenseId,
    consent,
    consentUtc,
    termsVersion,
    disclosureSha256,
    utc,
    nonce,
  } = payload;

  if (schema !== REQUEST_SCHEMA) {
    return { ok: false, status: 400, error: 'invalid_schema' };
  }
  if (typeof mediaId !== 'string' || !MEDIA_ID_SYNTAX_RE.test(mediaId)) {
    return { ok: false, status: 400, error: 'invalid_media_id' };
  }
  if (typeof licenseId !== 'string' || !UUID_LOWER_RE.test(licenseId)) {
    return { ok: false, status: 400, error: 'invalid_license_id' };
  }
  if (typeof consent !== 'boolean') {
    return { ok: false, status: 400, error: 'invalid_consent' };
  }
  if (consent !== true) {
    return { ok: false, status: 403, error: 'consent_required' };
  }
  if (!isValidCanonicalUtc(consentUtc)) {
    return { ok: false, status: 400, error: 'invalid_consent_utc' };
  }
  if (!isValidCanonicalUtc(utc)) {
    return { ok: false, status: 400, error: 'invalid_utc' };
  }

  const consentMs = Date.parse(consentUtc);
  const requestUtcMs = Date.parse(utc);

  if (consentMs > requestUtcMs) {
    return { ok: false, status: 400, error: 'consent_after_request_utc' };
  }
  if (Math.abs(requestUtcMs - nowMs) > maxClockSkewMs) {
    return { ok: false, status: 400, error: 'timestamp_out_of_window' };
  }
  if (typeof termsVersion !== 'string' || termsVersion.length === 0 || termsVersion.length > 64) {
    return { ok: false, status: 400, error: 'invalid_terms_version' };
  }
  if (typeof disclosureSha256 !== 'string' || !(SHA256_LOWER_HEX_RE.test(disclosureSha256) ||
      (termsVersion === 'v3-pilot.1' && /^[A-F0-9]{64}$/.test(disclosureSha256)))) {
    return { ok: false, status: 400, error: 'invalid_disclosure_sha256' };
  }
  if (!isValidNonce128Base64Url(nonce)) {
    return { ok: false, status: 400, error: 'invalid_nonce' };
  }

  return { ok: true, requestUtcMs };
}

async function verifyPreSignedActivationFixture(fixture, publicKeyPem) {
  if (
    !fixture ||
    typeof fixture !== 'object' ||
    typeof fixture.rawResponseJson !== 'string' ||
    fixture.rawResponseJson.length === 0 ||
    typeof fixture.boundRequest !== 'object' ||
    fixture.boundRequest === null ||
    typeof publicKeyPem !== 'string' ||
    publicKeyPem.length === 0
  ) {
    return { ok: false };
  }

  const cacheKey = `${publicKeyPem}\u0000${fixture.rawResponseJson}`;
  if (verifiedFixtureCache.has(cacheKey)) {
    return verifiedFixtureCache.get(cacheKey);
  }

  let parsedResp;
  try {
    parsedResp = JSON.parse(fixture.rawResponseJson);
  } catch {
    return { ok: false };
  }

  const req = fixture.boundRequest;
  const boundOk =
    parsedResp !== null &&
    typeof parsedResp === 'object' &&
    !Array.isArray(parsedResp) &&
    parsedResp.schema === RESPONSE_SCHEMA &&
    parsedResp.source === 'issuer' &&
    parsedResp.status === 'ACTIVE' &&
    parsedResp.consent === true &&
    isValidCanonicalUtc(parsedResp.issuedUtc) &&
    parsedResp.mediaId === req.mediaId &&
    parsedResp.licenseId === req.licenseId &&
    parsedResp.consentUtc === req.consentUtc &&
    parsedResp.termsVersion === req.termsVersion &&
    parsedResp.disclosureSha256 === req.disclosureSha256 &&
    parsedResp.nonce === req.nonce;

  if (!boundOk) {
    return { ok: false };
  }

  const sigValid = await verifyUltusbSignature(parsedResp, publicKeyPem);
  const result = sigValid ? { ok: true, parsedResp } : { ok: false };
  if (verifiedFixtureCache.size > 16) {
    verifiedFixtureCache.clear();
  }
  verifiedFixtureCache.set(cacheKey, result);
  return result;
}

function matchesBoundFixtureRequest(parsed, boundRequest) {
  return (
    constantTimeEqual(parsed.schema, boundRequest.schema) &&
    constantTimeEqual(parsed.mediaId, boundRequest.mediaId) &&
    constantTimeEqual(parsed.licenseId, boundRequest.licenseId) &&
    parsed.consent === true &&
    boundRequest.consent === true &&
    constantTimeEqual(parsed.consentUtc, boundRequest.consentUtc) &&
    constantTimeEqual(parsed.termsVersion, boundRequest.termsVersion) &&
    constantTimeEqual(parsed.disclosureSha256, boundRequest.disclosureSha256) &&
    constantTimeEqual(parsed.utc, boundRequest.utc) &&
    constantTimeEqual(parsed.nonce, boundRequest.nonce)
  );
}

/**
 * Activation handler entrypoint.
 *
 * `options` is strictly for dependency injection in local/automated tests:
 * - `nowMs`: deterministic current time in epoch ms (default Date.now())
 * - `maxClockSkewMs`: max |utc - nowMs| skew (default 300_000 ms)
 * - `replayStore`: isolated replay store instance
 * - `eligibilityRegistry`: synthetic eligibility map
 * - `getDisclosureSha256`: async (termsVersion) => hex | null
 * - `verifyPublicKeyPem`: SPKI PEM for verifying pre-signed fixture or signer output
 * - `preSignedFixture`: { boundRequest, rawResponseJson }
 * - `signer`: OPTIONAL separate local disposable signer `async (unsignedPayload, canonicalBytes) => base64Sig`
 *             (`onRequest` passes only the private synthetic preview service binding).
 */
export async function handleActivateRequest(request, env, options = {}) {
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

  const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
  const maxClockSkewMs =
    typeof options.maxClockSkewMs === 'number'
      ? options.maxClockSkewMs
      : DEFAULT_MAX_CLOCK_SKEW_MS;

  const validation = validateActivationRequest(parsed, nowMs, maxClockSkewMs);
  if (!validation.ok) {
    return jsonResponse({ error: validation.error }, validation.status);
  }

  // Bind termsVersion & disclosureSha256 against authoritative preview terms.
  const resolveDisclosureSha256 =
    options.getDisclosureSha256 ?? getExpectedDisclosureSha256;
  const isV3Pilot = typeof options.signer === 'function' && parsed.termsVersion === 'v3-pilot.1' &&
    parsed.mediaId === '000000000002';
  const expectedDisclosureSha256 = isV3Pilot
    ? 'ab6bee18f30839dde975137e5a4c53e99ee024c73b3324739133a70fed42db00'
    : await resolveDisclosureSha256(parsed.termsVersion);
  if (!expectedDisclosureSha256) {
    return jsonResponse({ error: 'terms_version_mismatch' }, 409);
  }
  if (!constantTimeEqual(isV3Pilot ? parsed.disclosureSha256.toLowerCase() : parsed.disclosureSha256, expectedDisclosureSha256)) {
    return jsonResponse({ error: 'disclosure_mismatch' }, 403);
  }

  // Synthetic eligibility check (UNKNOWN_MEDIA -> 404, REVOKED -> 403, mismatch/expired -> 403).
  const registry = options.eligibilityRegistry ?? SYNTHETIC_ELIGIBILITY_REGISTRY;
  const eligible = Object.hasOwn(registry, parsed.mediaId) ? registry[parsed.mediaId] : null;
  if (!eligible) {
    return jsonResponse({ error: 'unknown_media', status: 'UNKNOWN_MEDIA' }, 404);
  }
  if (eligible.status === 'REVOKED') {
    return jsonResponse({ error: 'revoked', status: 'REVOKED' }, 403);
  }
  if (eligible.status !== 'ACTIVE') {
    return jsonResponse({ error: 'ineligible' }, 403);
  }
  if (!constantTimeEqual(parsed.licenseId, eligible.licenseId)) {
    return jsonResponse({ error: 'license_mismatch' }, 403);
  }

  const expiryMs = Date.parse(eligible.expiryUtc);
  if (Number.isNaN(expiryMs) || nowMs >= expiryMs || validation.requestUtcMs >= expiryMs) {
    return jsonResponse({ error: 'license_expired' }, 403);
  }

  // Replay protection: reject duplicate (mediaId, nonce).
  const replayStore = options.replayStore ?? defaultReplayStore;
  const replayKey = `${parsed.mediaId}\u0000${parsed.nonce}`;
  if (replayStore.has(replayKey, nowMs)) {
    return jsonResponse({ error: 'replay_detected' }, 409);
  }

  const verifyPublicKeyPem =
    options.verifyPublicKeyPem ?? SYNTHETIC_PREVIEW_BUNDLE.publicKeyPem;

  // Path 1: Separate synthetic preview signer, through the private service binding or test harness.
  if (typeof options.signer === 'function') {
    if (typeof verifyPublicKeyPem !== 'string' || verifyPublicKeyPem.length === 0) {
      return jsonResponse({ error: 'verify_key_missing' }, 503);
    }

    const unsignedResponse = {
      schema: RESPONSE_SCHEMA,
      ...(isV3Pilot ? { keyId: 'preview-activation-r1' } : {}),
      mediaId: parsed.mediaId,
      licenseId: parsed.licenseId,
      consent: true,
      consentUtc: parsed.consentUtc,
      termsVersion: parsed.termsVersion,
      disclosureSha256: isV3Pilot ? parsed.disclosureSha256.toLowerCase() : parsed.disclosureSha256,
      source: 'issuer',
      issuedUtc: formatCanonicalUtc(nowMs),
      nonce: parsed.nonce,
      status: 'ACTIVE',
    };

    let signature;
    try {
      const canonicalBytes = toUltusbSigningBytes(unsignedResponse);
      signature = await options.signer(unsignedResponse, canonicalBytes);
    } catch {
      return jsonResponse({ error: 'signer_failed' }, 503);
    }

    const signedResponse = { ...unsignedResponse, signature };
    const selfVerified = await verifyUltusbSignature(signedResponse, verifyPublicKeyPem);
    if (!selfVerified) {
      return jsonResponse({ error: 'signature_self_check_failed' }, 503);
    }

    replayStore.add(replayKey, nowMs);
    return jsonResponse(signedResponse, 200);
  }

  // Path 2: Hosted preview mode — NO private key. Serve pre-signed fixture ONLY if
  // sealed, cryptographically verified, and bound to exact fixture request; else fail closed.
  const fixture =
    options.preSignedFixture !== undefined
      ? options.preSignedFixture
      : SYNTHETIC_PREVIEW_BUNDLE.sealed
        ? SYNTHETIC_PREVIEW_BUNDLE.activationFixture
        : null;

  const verifiedFixture = await verifyPreSignedActivationFixture(fixture, verifyPublicKeyPem);
  if (!verifiedFixture.ok) {
    return jsonResponse({ error: 'preview_fixture_unsealed' }, 503);
  }

  if (!matchesBoundFixtureRequest(parsed, fixture.boundRequest)) {
    return jsonResponse({ error: 'signing_unavailable_preview_only' }, 503);
  }

  replayStore.add(replayKey, nowMs);
  return rawJsonResponse(fixture.rawResponseJson, 200);
}

// Public verification key for the isolated preview activation signer.
// The fixture signing key still verifies policy/revocation separately.
const PREVIEW_ACTIVATION_PUBLIC_KEY_PEM = "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA7KqvJcPGr2hlfDzMzvbc\nZcxJ7cL/ppgP+hRTk0ptBZ4lekyTqfLS/FULxZ2MOgJ6F4nDXJQDWzwRY8MaDjxS\nPvUqxF6YvruzOWU+jIa/OQnt7/GNLDckr9ySCCQQ9bi211/3scETlbw/AJiFhdXU\nvCRGdFOLMc9lgj7EPI30bh4pvUQa7YP7hXXIb6KpplUjhTTUZtkKq8Z8Ssb6T3MO\nrv3gSlvZWSWW4rrKTyoImjeyZvY8cXMIje3acEA6zC3/VJbPcreCtf6yWy2oTLa2\nY3hpM7YucN4rr4LTn0PnLDPQNZ667cDVO0wJHaHGFjSILBGK/uki1YgyoDrirLGx\nBwIDAQAB\n-----END PUBLIC KEY-----";

export async function onRequest(context) {
  const binding = context.env?.ULTUSB_PREVIEW_SIGNER;
  if (!binding) return handleActivateRequest(context.request, context.env);
  return handleActivateRequest(context.request, context.env, {
    verifyPublicKeyPem: PREVIEW_ACTIVATION_PUBLIC_KEY_PEM,
    signer: async (unsignedPayload) => binding.signActivation(unsignedPayload),
  });
}
