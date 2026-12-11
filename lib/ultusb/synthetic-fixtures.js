// Synthetic preview-only eligibility registry, terms/disclosure definitions,
// and pre-signed fixture container for Ultimate USB WEBSITE PREVIEW.
//
// SECURITY INVARIANTS:
// - NO private keys anywhere in website code or configuration.
// - NO real production licenses, media IDs, or production keys.
// - Unsealed fixtures fail closed (HTTP 503) until sealed offline by
//   `node tools/ultusb/generate-synthetic-fixtures.mjs`.

import { sha256Hex } from './canonical-json.js';

export const SYNTHETIC_TERMS_VERSION = 'consent-v2.1';

export const SYNTHETIC_DISCLOSURE_TEXT =
  'ULTUSB Preview Consent (consent-v2.1): Online activation sends only build ' +
  'license identifiers, consent metadata, UTC timestamp, and a random nonce to ' +
  'the issuer preview endpoint. No machine name, username, hardware ID, or ' +
  'host inventory is transmitted. Connecting network IP is visible to HTTPS ' +
  'transport. Synthetic preview fixture only.';

const disclosureHashCache = new Map();

export const SYNTHETIC_TERMS_REGISTRY = Object.freeze({
  [SYNTHETIC_TERMS_VERSION]: Object.freeze({
    termsVersion: SYNTHETIC_TERMS_VERSION,
    disclosureText: SYNTHETIC_DISCLOSURE_TEXT,
  }),
});

export async function getExpectedDisclosureSha256(termsVersion) {
  const entry = SYNTHETIC_TERMS_REGISTRY[termsVersion];
  if (!entry) {
    return null;
  }
  if (!disclosureHashCache.has(termsVersion)) {
    const digest = await sha256Hex(entry.disclosureText);
    disclosureHashCache.set(termsVersion, digest);
  }
  return disclosureHashCache.get(termsVersion);
}

/**
 * Synthetic preview eligibility registry.
 * - 000000000001 matches existing functions/api/ultusb/revoked.js (REVOKED)
 * - 000000000002 is the primary synthetic ACTIVE preview build
 * - LAB-ACT-0001 is an additional synthetic ACTIVE lab build (for disposable-signer tests)
 * - LAB-EXPIRED-0001 is a synthetic EXPIRED lab build (for expiry rejection tests)
 */
export const SYNTHETIC_ELIGIBILITY_REGISTRY = Object.freeze({
  '000000000001': Object.freeze({
    mediaId: '000000000001',
    licenseId: '00000000-0000-4000-8000-000000000001',
    status: 'REVOKED',
    expiryUtc: '2027-12-31T23:59:59Z',
  }),
  '000000000002': Object.freeze({
    mediaId: '000000000002',
    licenseId: '00000000-0000-4000-8000-000000000002',
    status: 'ACTIVE',
    expiryUtc: '2027-12-31T23:59:59Z',
  }),
  'LAB-ACT-0001': Object.freeze({
    mediaId: 'LAB-ACT-0001',
    licenseId: '11111111-1111-4111-8111-111111111111',
    status: 'ACTIVE',
    expiryUtc: '2027-12-31T23:59:59Z',
  }),
  'LAB-EXPIRED-0001': Object.freeze({
    mediaId: 'LAB-EXPIRED-0001',
    licenseId: '22222222-2222-4222-8222-222222222222',
    status: 'ACTIVE',
    expiryUtc: '2025-01-01T00:00:00Z',
  }),
});

/**
 * Pre-signed synthetic fixture bundle.
 * Starts UNSEALED (`sealed: false`) so no hand-fabricated signature is ever
 * passed off as valid; hosted preview endpoints fail closed (503) until the
 * offline script `node tools/ultusb/generate-synthetic-fixtures.mjs` seals
 * these constants with real RSA-2048 signatures and discards the private key.
 */
export const SYNTHETIC_PREVIEW_BUNDLE = Object.freeze({
  "sealed": true,
  "publicKeyPem": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA1o3LMe3lehEP5ghXAv/S\nd2OKQbi83hOcHYVYN/XyzPX4WYBHefOy3MndqwWY/C8bnpjAqgGgiB2WHy+8TtM0\n2P6udR98ydWWF0n2FKsu1c3D711bgUxDm/nW6cQGTHC+5/DoPhOOXB9lM6doA7p4\ntkoa5vnTpQtSr0eo4hcIdseWzrGK2gulGDNKFdGIaCLZaBuxcSdL3PC8cB/lwPBy\nhONEvTMsX7MfAR2bLxqV5BlAbaF4p9WxH5lR4fsTqyenmQxXykEseCqsg0nHSxrI\nFtRuOM+G62Gzk5SEFIwUlLKHX483qauvIzvIGlo6tmdpPijDk0z8alcYhHtceaeN\nvwIDAQAB\n-----END PUBLIC KEY-----",
  "activationFixture": {
    "boundRequest": {
      "schema": "ultusb.activation-request/1",
      "mediaId": "000000000002",
      "licenseId": "00000000-0000-4000-8000-000000000002",
      "consent": true,
      "consentUtc": "2026-12-11T06:55:56Z",
      "termsVersion": "consent-v2.1",
      "disclosureSha256": "f562e7547cdc2794f4f725eb99ce4c63158374c46ddeb029d82a3d4e4af71cfa",
      "utc": "2026-12-11T06:57:20Z",
      "nonce": "xbcAYBMwfxuZvBv7N0Rd1Q"
    },
    "rawResponseJson": "{\"schema\":\"ultusb.activation/1\",\"mediaId\":\"000000000002\",\"licenseId\":\"00000000-0000-4000-8000-000000000002\",\"consent\":true,\"consentUtc\":\"2026-12-11T06:55:56Z\",\"termsVersion\":\"consent-v2.1\",\"disclosureSha256\":\"f562e7547cdc2794f4f725eb99ce4c63158374c46ddeb029d82a3d4e4af71cfa\",\"source\":\"issuer\",\"issuedUtc\":\"2026-12-11T06:57:21Z\",\"nonce\":\"xbcAYBMwfxuZvBv7N0Rd1Q\",\"status\":\"ACTIVE\",\"signature\":\"vi8P7BrNVw+7ryYASfJJpAU4RquPqMCUralU/NBPCKET3LkIavLpatQ2li7x2u/8sTSuyOwfNxdNwA4od+v0qe7Uk3ijBkUmqOF46AjTDAwHXDrRM0MHC9/QqoQ1oC/CofZR2w/FzWJd6jt9b/ge9rgdQAAVQKwRAUlx/Bzo7yOzXGsCCUZrKR3NXdEcqDT8+IXurOjJPQXLoVrQYHrjPi8GrRn59qq0kikLvDfNeN1ugaqIN5NJTwrjQ6nJWxj6i61ipXb2PCrIYRIilQWqZJ2xL+U93hZ0TEuJFwN3c3VzDXHSU84evMoycOMH7KHp4K20B8mFrH9dnYy/hp1m5w==\"}"
  },
  "policyAuthenticRawJson": "{\"schema\":\"ultusb.policy/1\",\"policyVersion\":2,\"issuedUtc\":\"2026-12-11T06:57:20Z\",\"activationMode\":\"issuer\",\"requireIssuerActivation\":true,\"minimumTermsVersion\":\"consent-v2.1\",\"signature\":\"ZuILwtZ3G7fHG0NBkxjnZcAeD+Hs/DgcCEsJQCtJTNgIXxqins1Uc6+GwKTHNspvqEgRwMNUgwkpxXSti9GD3qOW/iiOx7mCfkVO6ptNL+BooYnv4PsinheuLw6LzOamEIL1thq0THlBwqqhFII9+ArBbECNnQM5g6rHRG6v/52vIiOBRO0vYZLM/4LcJ2poiKIu/OyGDS+VvErgi1uDC9TYvA1qqmBu3VUakhnz2f/z7Qs4bkXz1MTR6h0aMXsP2pvMersMLriE9D6w4QL05lrb9qtmxPV+2W7A0eKxS6nElqliVF6UgW26icY6C/XSSVyveQHeJbIcXo9FUxt5zw==\"}",
  "policyTamperedRawJson": "{\"schema\":\"ultusb.policy/1\",\"policyVersion\":2,\"issuedUtc\":\"2026-12-11T06:57:20Z\",\"activationMode\":\"local\",\"requireIssuerActivation\":false,\"minimumTermsVersion\":\"consent-v2.1\",\"signature\":\"ZuILwtZ3G7fHG0NBkxjnZcAeD+Hs/DgcCEsJQCtJTNgIXxqins1Uc6+GwKTHNspvqEgRwMNUgwkpxXSti9GD3qOW/iiOx7mCfkVO6ptNL+BooYnv4PsinheuLw6LzOamEIL1thq0THlBwqqhFII9+ArBbECNnQM5g6rHRG6v/52vIiOBRO0vYZLM/4LcJ2poiKIu/OyGDS+VvErgi1uDC9TYvA1qqmBu3VUakhnz2f/z7Qs4bkXz1MTR6h0aMXsP2pvMersMLriE9D6w4QL05lrb9qtmxPV+2W7A0eKxS6nElqliVF6UgW26icY6C/XSSVyveQHeJbIcXo9FUxt5zw==\"}",
  "policyStaleRawJson": "{\"schema\":\"ultusb.policy/1\",\"policyVersion\":1,\"issuedUtc\":\"2026-12-10T06:57:20Z\",\"activationMode\":\"local\",\"requireIssuerActivation\":false,\"minimumTermsVersion\":\"consent-v2.1\",\"signature\":\"vBAmHjbt44uhA73NzS5qlGvTk5DlU5bBLNRJjHyr/dvXNJLvn6yWuiqXMO2aNb9nnHY/pBFrgM+iquXTBOtrdQisAA65Wq0orLlxGGYaMba6VJj/PB5UidmEVpu3zjt6z+mr7vYGBubMhFHT4kwUlvOxEz21vRxQRqQOArzKtZbNNeot3bMnBheep+NrKYXSG45eXN/2md3M/4fhDKfC9pnVRr5JSnga36N0aD3WUoyTIxl50R22G0KwegbrSZ9BmNVNn1TU2f5XW5Y9pKm2OZ5KUrcW0GPrQX4qwAFXVNpxec6yy4ZCAPXFDX3RvNngGBvTm0V+QYQ/DsOiqFgAwg==\"}"
});
