const LAB_HOST = 'ultusb-beacon-v2-preview.signal-shield-solutions-site.pages.dev';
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
const LAB_FIXTURE = "{\"schema\":\"ultusb.revoked/1\",\"issuedUtc\":\"2026-12-11T04:35:57Z\",\"revoked\":[{\"mediaId\":\"000000000001\",\"revokedUtc\":\"2026-12-11T04:35:57Z\"}],\"signature\":\"VyzcFuoAcdL7BiTv+hCfQ9Awum4pF9Yl6BHDEH0eQikeQbsoD49EvYIPqo2fOj3KqY8ij2Fytseq9QYCHkKzGC2jFnGA8fq/jOZ0/maqSrdP4k/j/lBKlYj/mrG4k0W77LN7eqQH8SIFqk5uL96mbOKrXpTpdo+b7wM8+4XHzPODLcnvi6E1VQTbeDGHNkyxF2L9i74/AfBD4AiaomxBF9D0wv3pm3hmCVGnfE/ktFzTxLBaYNpGiCJ+G6fIyd0M828JcHLD1dW8iIB+C8RvuFl8Qp2isUXYqhdIGOGqxTIAMwHpJ71u/WSGji2o6X8hbjKH7Bw+STjuDQtn2EVcVA==\"}";
export async function onRequest({request}) {
  const denied = enforcePreviewGate(request);
  if (denied) return denied;
  if (request.method !== 'GET') return jsonResponse({error:'method_not_allowed'},405,{'allow':'GET'});
  return new Response(LAB_FIXTURE,{status:200,headers:securityHeaders({'content-type':'application/json; charset=utf-8'})});
}
