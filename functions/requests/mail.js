// Sends the job pages' customer mail through the mail service this site already uses. Only the job pages' own signed calls get in.
import { brevo } from './submit.js';
const reply = (status, ok) => Response.json({ok}, {status, headers:{'Cache-Control':'no-store'}});
const EMAIL = /^[^\s@<>"',;:()\\]+@[^\s@<>"',;:()\\]+\.[a-z]{2,}$/;
export async function onRequest({request, env}){
  if(request.method !== 'POST' || !env.JOBS_MAIL_KEY) return reply(404, false);
  const raw = await request.text(), sig = request.headers.get('x-sig') || '';
  if(raw.length > 20000 || !/^[0-9a-f]{64}$/.test(sig)) return reply(403, false);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.JOBS_MAIL_KEY), {name:'HMAC',hash:'SHA-256'}, false, ['verify']);
  if(!(await crypto.subtle.verify('HMAC', key, Uint8Array.from(sig.match(/../g), h => parseInt(h,16)), new TextEncoder().encode(raw)))) return reply(403, false);
  let m; try{ m = JSON.parse(raw); }catch{ return reply(400, false); }
  if(!(Math.abs(Date.now() - m.at) < 300000) || typeof m.to !== 'string' || m.to.length > 254 || !EMAIL.test(m.to) || typeof m.subject !== 'string' || /[\r\n]/.test(m.subject) || typeof m.text !== 'string') return reply(400, false);
  try{
    const from = (await brevo(env, 'templates/' + env.BREVO_DOI_TEMPLATE_ID)).sender.email;
    await brevo(env, 'email', {method:'POST', body:JSON.stringify({sender:{name:'Signal & Shield Solutions',email:from}, to:[{email:m.to}], replyTo:{email:'support@signalshieldsolutions.com'},
      subject:m.subject.slice(0,150), textContent:m.text, ...(typeof m.stop === 'string' && m.stop.startsWith('https://signalshieldsolutions.com/stop/') && {headers:{'List-Unsubscribe':'<' + m.stop + '>'}})})});
    return reply(200, true);
  }catch{ return reply(502, false); }
}
