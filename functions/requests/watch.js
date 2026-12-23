import {hash, sendUnsent} from './submit.js';
const DAY = 86400000, answer = (body, status = 200) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});

// For the owner's PC only. The database holds the hash of a random key; the key itself stays on that PC.
// Without ?show=1 the answer has no visitor details.
export async function onRequestGet({request, env}){
  try{
    const key = request.headers.get('X-Watch-Key') || '';
    const known = await env.FORM_REQUESTS.prepare("SELECT value FROM settings WHERE name = 'watch_key_sha256'").first();
    if(key.length < 32 || !known || await hash(key) !== known.value) return answer({ok:false}, 403);
    await sendUnsent(env);
    if(new URL(request.url).searchParams.get('show') === '1'){
      const {results} = await env.FORM_REQUESTS.prepare('SELECT created_at, subject, fields, sent_at FROM requests ORDER BY created_at DESC LIMIT 100').all();
      return answer({ok:true, requests:results});
    }
    const {results} = await env.FORM_REQUESTS.prepare('SELECT id, created_at, sent_at IS NOT NULL AS mailed FROM requests WHERE created_at > ? OR sent_at IS NULL ORDER BY created_at LIMIT 1000').bind(Date.now() - 30*DAY).all();
    return answer({ok:true, requests:results});
  }catch{ return answer({ok:false}, 503); }
}
