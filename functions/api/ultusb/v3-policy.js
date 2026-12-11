// Isolated synthetic V3 acceptance policy, signed offline with a disposable policy key.
// This key is not trusted by, or packaged with, any issued stick.
import { enforcePreviewGate, jsonResponse, rawJsonResponse } from '../../../lib/ultusb/http.js';
const POLICY_JSON = "{\"schema\":\"ultusb.policy/1\",\"keyId\":\"preview-v3-offline-policy-r1\",\"policySeq\":1,\"issuedUtc\":\"2026-12-11T14:08:02Z\",\"validUntilUtc\":\"2026-12-18T14:08:02Z\",\"requireActivation\":true,\"activateUrl\":\"https://ultusb-beacon-v2-preview.signal-shield-solutions-site.pages.dev/api/ultusb/activate\",\"signature\":\"Rph+JassnMZoZnoMIOGFCFVa9x+n+XtPULV4m4TnvoIpC2Mrl7l+5Hh5yNPY2259NjrwIsT5dCfM/9L1fz6Xwf3UGGcLBps0YlGNUZEFudCmtGGslF2+MnbOE+1kG02CjGa6XOtQeTWkMWBjRkMOHde8FD1cj0Ek73LgflAEMMjC2WTv8no3nUPEiUlOQi4bD7Uv4wuMc+VcRCUobi2TBdLl/quBEV70rz95GdmqrDtBdrndOlQHG/Gn7dj3F+cAFWGruQYetdkRT01d612x9Q0h+onXkPMgm6hPFxakM6nklvWbW2Wj4M62by1jtwSEdLaqVfgGk2fdSdYJoj+j0g==\"}";
export function onRequest({request}) {
  const denied = enforcePreviewGate(request);
  if (denied) return denied;
  if (request.method !== 'GET') return jsonResponse({error:'method_not_allowed'},405,{Allow:'GET'});
  return rawJsonResponse(POLICY_JSON,200);
}
