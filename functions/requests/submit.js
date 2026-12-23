// Website requests: stored first, then mailed. The visitor is told "ok" only once the request is stored.
const ORIGINS = new Set(['https://signalshieldsolutions.com', 'https://www.signalshieldsolutions.com']);
const MAIL_TO = 'support@signalshieldsolutions.com';
const MAX_BYTES = 16384, PER_VISITOR = 5, PER_DAY = 300, KEEP_DAYS = 90, MINUTE = 60000, DAY = 86400000;
const reply = (status, success) => Response.json({success}, {status, headers:{'Cache-Control':'no-store'}});

export async function hash(value){
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
}

async function readBody(request){
  const reader = request.body?.getReader(), decoder = new TextDecoder();
  let size = 0, body = '';
  while(reader){
    const {done,value} = await reader.read();
    if(done) break;
    size += value.byteLength;
    if(size > MAX_BYTES){ await reader.cancel(); return null; }
    body += decoder.decode(value,{stream:true});
  }
  return body + decoder.decode();
}

// The sender is the one the live-print signup mail already uses, read from its Brevo template.
export async function brevo(env, path, init = {}){
  const response = await fetch('https://api.brevo.com/v3/smtp/' + path,
    {...init, headers:{'api-key':env.BREVO_API_KEY,'Content-Type':'application/json'}, signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw new Error('mail service refused');
  return response.json();
}

// Mails what has not been mailed yet, longest waiting first. The claim stops two calls from mailing the same one.
export async function sendUnsent(env, now = Date.now()){
  const {results} = await env.FORM_REQUESTS.prepare(
    'SELECT id FROM requests WHERE sent_at IS NULL AND last_try < ? ORDER BY last_try, created_at LIMIT 5').bind(now - 2*MINUTE).all();
  if(!results.length) return;
  let from;
  for(const {id} of results){
    const row = await env.FORM_REQUESTS.prepare(
      'UPDATE requests SET last_try = ?, tries = tries + 1 WHERE id = ? AND sent_at IS NULL AND last_try < ? RETURNING *').bind(now, id, now - 2*MINUTE).first();
    if(!row) continue;
    try{
      from ??= (await brevo(env, 'templates/' + env.BREVO_DOI_TEMPLATE_ID)).sender.email;
      await brevo(env, 'email', {method:'POST', body:JSON.stringify({
        sender:{name:'Website request',email:from}, to:[{email:MAIL_TO}],
        ...(row.tries < 4 && {replyTo:{email:row.email}}), // An address the mail service rejects must not block the mail for good.
        subject:row.subject,
        textContent:row.fields + '\n\nReceived: ' + new Date(row.created_at).toISOString() + '\nReference: ' + row.id.slice(0,8)})});
      await env.FORM_REQUESTS.prepare('UPDATE requests SET sent_at = ? WHERE id = ?').bind(now, id).run();
    }catch{ /* stays unsent; tried again by /requests/retry */ }
  }
}

export async function onRequest({request, env, waitUntil}){
  if(request.method !== 'POST') return reply(405, false);
  if(!ORIGINS.has(request.headers.get('Origin'))) return reply(403, false);
  if(!env.FORM_REQUESTS || !env.BREVO_API_KEY || !env.BREVO_DOI_TEMPLATE_ID) return reply(503, false);
  if(!request.headers.get('Content-Type')?.includes('application/x-www-form-urlencoded')) return reply(415, false);
  try{
    const body = await readBody(request);
    if(body === null) return reply(413, false);
    const data = new URLSearchParams(body);
    if(data.get('_hp')) return reply(200, true); // Honeypot: only a robot fills this in.
    const email = (data.get('email') || '').trim();
    if(email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, false);
    const subject = (data.get('_subject') || 'Website inquiry').replace(/\s+/g,' ').trim().slice(0,150);
    const fields = [...data].filter(([k,v]) => !k.startsWith('_') && v.trim())
      .map(([k,v]) => k.replace(/[_\s]+/g,' ') + ': ' + v.trim()).join('\n');
    const now = Date.now(), db = env.FORM_REQUESTS;
    const visitor = await hash(env.BREVO_API_KEY + ':' + (request.headers.get('CF-Connecting-IP') || 'unknown'));
    // The same request sent twice in one day (a second click, "Try again") is kept once.
    const id = await hash(new Date(now).toISOString().slice(0,10) + '\n' + subject + '\n' + fields);
    const known = await db.prepare('SELECT 1 FROM requests WHERE id = ?').bind(id).first();
    if(!known){
      const n = await db.prepare('SELECT COUNT(*) AS today, COALESCE(SUM(visitor = ? AND created_at > ?), 0) AS mine FROM requests WHERE created_at > ?')
        .bind(visitor, now - 10*MINUTE, now - DAY).first();
      if(n.mine >= PER_VISITOR || n.today >= PER_DAY) return reply(429, false);
      await db.prepare('INSERT OR IGNORE INTO requests (id, created_at, visitor, email, subject, fields, last_try, tries) VALUES (?, ?, ?, ?, ?, ?, 0, 0)')
        .bind(id, now, visitor, email, subject, fields).run();
    }
    // Stored. Mail and clean-up go on after the visitor has the answer; mail never sent is never deleted.
    waitUntil((async () => {
      await sendUnsent(env, now);
      await db.prepare('DELETE FROM requests WHERE sent_at IS NOT NULL AND created_at < ?').bind(now - KEEP_DAYS*DAY).run();
    })().catch(() => {}));
    return reply(200, true);
  }catch{ return reply(503, false); }
}
