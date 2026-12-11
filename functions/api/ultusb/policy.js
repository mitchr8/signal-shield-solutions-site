// Cloudflare Pages Function: /api/ultusb/policy
// Preview-only anonymous HTTPS GET endpoint serving byte-exact pre-signed
// synthetic versioned rollout policy (ultusb.policy/1).
//
// SECURITY INVARIANTS:
// - Separate from /api/ultusb/revoked (no revocation data, no identity data)
// - Anonymous GET only (rejects query params, no auth/identity headers used)
// - Explicit preview host only, HTTPS only (fail-closed)
// - NO production keys, NO private keys, NO dynamic signing
// - Self-verifies pre-signed static bytes against synthetic public key before
//   serving; fails closed (503) if unsealed or tampered.
// - Never re-serializes on success: serves byte-exact pre-signed JSON.

import {
  cancelBodyQuietly,
  enforcePreviewGate,
  isValidCanonicalUtc,
  jsonResponse,
  rawJsonResponse,
} from '../../../lib/ultusb/http.js';
import { verifyUltusbSignature } from '../../../lib/ultusb/canonical-json.js';
import { SYNTHETIC_PREVIEW_BUNDLE } from '../../../lib/ultusb/synthetic-fixtures.js';

const POLICY_SCHEMA = 'ultusb.policy/1';
const ALLOWED_POLICY_KEYS = Object.freeze([
  'schema',
  'policyVersion',
  'issuedUtc',
  'activationMode',
  'requireIssuerActivation',
  'minimumTermsVersion',
  'signature',
]);

const verifiedPolicyCache = new Map();

export function validatePolicyPayload(payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return false;
  }

  const keys = Object.keys(payload);
  if (keys.length !== ALLOWED_POLICY_KEYS.length) {
    return false;
  }
  for (const key of ALLOWED_POLICY_KEYS) {
    if (!Object.hasOwn(payload, key)) {
      return false;
    }
  }

  const {
    schema,
    policyVersion,
    issuedUtc,
    activationMode,
    requireIssuerActivation,
    minimumTermsVersion,
    signature,
  } = payload;

  if (schema !== POLICY_SCHEMA) {
    return false;
  }
  if (!Number.isSafeInteger(policyVersion) || policyVersion < 1) {
    return false;
  }
  if (!isValidCanonicalUtc(issuedUtc)) {
    return false;
  }
  if (activationMode !== 'local' && activationMode !== 'issuer') {
    return false;
  }
  if (typeof requireIssuerActivation !== 'boolean') {
    return false;
  }
  if (requireIssuerActivation !== (activationMode === 'issuer')) {
    return false;
  }
  if (
    typeof minimumTermsVersion !== 'string' ||
    minimumTermsVersion.length === 0 ||
    minimumTermsVersion.length > 64
  ) {
    return false;
  }
  if (typeof signature !== 'string' || signature.length === 0) {
    return false;
  }

  return true;
}

async function verifyRawPolicyFixture(rawJson, publicKeyPem) {
  if (
    typeof rawJson !== 'string' ||
    rawJson.length === 0 ||
    typeof publicKeyPem !== 'string' ||
    publicKeyPem.length === 0
  ) {
    return false;
  }

  const cacheKey = `${publicKeyPem}\u0000${rawJson}`;
  if (verifiedPolicyCache.has(cacheKey)) {
    return verifiedPolicyCache.get(cacheKey);
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return false;
  }

  if (!validatePolicyPayload(parsed)) {
    return false;
  }

  const valid = await verifyUltusbSignature(parsed, publicKeyPem);
  if (verifiedPolicyCache.size > 16) {
    verifiedPolicyCache.clear();
  }
  verifiedPolicyCache.set(cacheKey, valid);
  return valid;
}

/**
 * Policy handler entrypoint.
 * `options` is for test injection only (pre-signed raw JSON + synthetic public key).
 */
export async function handlePolicyRequest(request, env, options = {}) {
  const denied = enforcePreviewGate(request, env);
  if (denied) {
    await cancelBodyQuietly(request.body);
    return denied;
  }

  if (request.method !== 'GET') {
    await cancelBodyQuietly(request.body);
    return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
  }

  const u = new URL(request.url);
  if (u.search !== '') {
    return jsonResponse({ error: 'query_not_allowed' }, 400);
  }

  const rawJson =
    options.rawPolicyJson !== undefined
      ? options.rawPolicyJson
      : SYNTHETIC_PREVIEW_BUNDLE.sealed
        ? SYNTHETIC_PREVIEW_BUNDLE.policyAuthenticRawJson
        : '';

  const publicKeyPem =
    options.verifyPublicKeyPem !== undefined
      ? options.verifyPublicKeyPem
      : SYNTHETIC_PREVIEW_BUNDLE.publicKeyPem;

  const authentic = await verifyRawPolicyFixture(rawJson, publicKeyPem);
  if (!authentic) {
    return jsonResponse({ error: 'preview_policy_unsealed' }, 503);
  }

  // Serve exact pre-signed bytes unmodified.
  return rawJsonResponse(rawJson, 200);
}

/**
 * Catch-all Cloudflare Pages Function handler.
 */
export async function onRequest(context) {
  return handlePolicyRequest(context.request, context.env);
}
