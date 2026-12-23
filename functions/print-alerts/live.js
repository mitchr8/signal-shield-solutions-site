// The owner's PC says "a print is live"; the website checks that itself and sends one mail to the live-print list with its own Brevo key.
// Every call is signed on that PC with a key Windows does not give out. The database holds only the public half, which can check a signature but not make one.
// A call can choose no text; an address only for the one test mail.
const DAY = 86400000, LEASE = 120000, PER_DAY = 2, TESTS_PER_DAY = 3, TRIES_PER_DAY = 10, CLOCK = 300000, PAGE_SIZE = 500, MOST_PAGES = 40, GONE_OUT = ['queued','in_process','inProcess','sent','archive'];
const VIDEO = 'https://customer-biq66v3wnxdbml6l.cloudflarestream.com/768ce5167f044a10adc652f56dedd53d/lifecycle';
const PAGE = 'https://raw.githubusercontent.com/mitchr8/signal-shield-solutions-site/live-data/data/current-print.json'; // what the live page reads
const SUBJECT = 'A live print just started!', NAME = 'Signal & Shield Solutions';
const answer = (body, status = 200) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});

// Which of Brevo's own reasons for refusing a test address this is. Its text can hold the address, so only these sentences go on.
function reason(text){
  let said; try{ said = JSON.parse(text); }catch{ return ''; }
  const named = name => Object.entries(said || {}).some(([key, value]) => key.toLowerCase() === name && value?.length > 0);
  const why = [named('unexistingemails') && 'it does not know this address', named('withoutlistemails') && 'this address is on no list', named('blacklistedemails') && 'this address is blocked or unsubscribed there'].filter(Boolean);
  return why.join(', and ') || (typeof said?.code === 'string' && /^[a-z_]{1,40}$/.test(said.code) ? 'it names none of the address reasons, only the code ' + said.code : '');
}
async function brevo(env, path, method = 'GET', body){
  const response = await fetch('https://api.brevo.com/v3/' + path, {method, signal:AbortSignal.timeout(12000),
    headers:{'api-key':env.BREVO_API_KEY,'Content-Type':'application/json',Accept:'application/json'}, ...(body && {body:JSON.stringify(body)})});
  if(!response.ok) throw Object.assign(new Error('mail service refused'), {code:response.status, reason:reason(await response.text().catch(() => ''))});
  const text = await response.text();
  return text ? JSON.parse(text) : {};
}

const model = id => { const text = String(id ?? '').trim(); return text === '0' ? '' : text; }; // the printer says 0 when it has no number for a print
const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
async function signed(request, db, text){
  const time = request.headers.get('X-Print-Time') || '', sign = request.headers.get('X-Print-Sign') || '';
  const known = await db.prepare("SELECT value FROM settings WHERE name = 'print_public_key'").first();
  if(!known || !/^\d{13}$/.test(time) || Math.abs(Date.now() - Number(time)) > CLOCK || !/^[A-Za-z0-9+/]{86}==$/.test(sign)) return false;
  const key = await crypto.subtle.importKey('raw', bytes(known.value), {name:'ECDSA',namedCurve:'P-256'}, false, ['verify']);
  return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'}, key, bytes(sign), new TextEncoder().encode('live-print ' + time + ' ' + text));
}

// Who is on the list, as numbers only. Brevo marks a contact that confirmed its sign-up with DOUBLE_OPT-IN.
async function audience(env){
  const list = Number(env.BREVO_ALERT_LIST_ID), got = {people:0, confirmed:0, unsubscribed:0};
  for(let page = 0; page < MOST_PAGES; page++){
    const {contacts = []} = await brevo(env, 'contacts/lists/' + list + '/contacts?sort=asc&limit=' + PAGE_SIZE + '&offset=' + page * PAGE_SIZE);
    for(const c of contacts){
      if(c.emailBlacklisted || c.listUnsubscribed?.includes(list)){ got.unsubscribed++; continue; }
      got.people++;
      if(['1','yes','true'].includes(String(c.attributes?.['DOUBLE_OPT-IN'] ?? '').toLowerCase())) got.confirmed++;
    }
    if(contacts.length < PAGE_SIZE) return got;
  }
  throw new Error('the list is too long to check');
}

// The print data holds a file name. People get its words: no file ending, plate count, FIXED or underscore.
function clean(name){
  const parts = String(name ?? '').slice(0,500).split(/(?:\.(?:b?gcode|3mf|stl|obj|step|stp|amf))+(?![a-z0-9])/i).map(part => part.replace(/_/g,' ')
    .replace(/\b(?:\d+\s*plates?|plates?\s*\d+(?:\s*of\s*\d+)?|fixed)\b/gi,' ').replace(/\(\s*\)|\[\s*\]/g,' ').replace(/\s+/g,' ').replace(/^[\s.,+–-]+|[\s.,+–-]+$/g,''));
  const words = parts.filter((part, n) => /\p{L}{2}/u.test(part) && parts.findIndex(p => p.toLowerCase() === part.toLowerCase()) === n);
  return words.join(' – ').slice(0,120) || 'A new shop print';
}

// The live page shows a print when the video is on and the print data says so. The title comes from there too, never from the caller.
async function shownPrint(project){
  const read = async url => {
    const response = await fetch(url, {headers:{'User-Agent':'SignalShield-LiveAlerts/1.0',Accept:'application/json'}, signal:AbortSignal.timeout(10000)});
    if(!response.ok) throw new Error('not readable');
    return response.json();
  };
  let video, print;
  try{ [video, print] = await Promise.all([read(VIDEO), read(PAGE)]); }catch{ return {why:'The live page could not be checked'}; }
  const found = {title:clean(print?.title), project:(model(print?.projectId) || String(print?.title || '')).slice(0,200)};
  if(video?.live !== true) return {...found, why:'The live page shows no video'};
  if(!print.active || !print.cameraAvailable || print.streamPublic === false) return {...found, why:'The live page shows no print yet'};
  if(project !== undefined && model(project) !== model(print.projectId)) return {...found, why:'The live page still shows another print'};
  return found;
}

const plain = text => text.replace(/[{}%]/g,'').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); // no HTML and no Brevo {{ tags }} from a file name
// The postal address is a settings row, not part of this public code. Without one its line is left out.
const postal = async db => (await db.prepare("SELECT value FROM settings WHERE name = 'print_mail_address'").first())?.value || '';
function letter(title, address){
  return '<html><body><h1>We’re printing live!</h1><p>' + plain(title) + '</p><p><a href="https://signalshieldsolutions.com/live-prints#stream">Watch the live print</a></p>' +
    '<hr><p>Signal &amp; Shield Solutions' + (address && '<br>' + plain(address)) + '</p>' +
    '<p>You get this email because you signed up for live-print alerts on signalshieldsolutions.com and confirmed your address.</p><p><a href="{{ unsubscribe }}">Unsubscribe from print alerts</a></p></body></html>';
}
const campaign = (env, name, title, from, address) => ({name, type:'classic', subject:SUBJECT, sender:{email:from,name:NAME}, replyTo:from, recipients:{listIds:[Number(env.BREVO_ALERT_LIST_ID)]}, htmlContent:letter(title, address)});
const sender = async env => (await brevo(env, 'smtp/templates/' + env.BREVO_DOI_TEMPLATE_ID)).sender.email; // the address the sign-up mail comes from

// What would go out and to how many. Reads only: nothing is made, sent or remembered.
async function dry(env, db, print, now, to){
  const look = async (path, take) => { try{ return take(await brevo(env, path)); }catch(error){ return 'not readable' + (error.code ? ' (' + error.code + ')' : ''); } };
  const [list, from, account, campaigns, sent] = await Promise.all([
    audience(env).catch(error => 'not readable' + (error.code ? ' (' + error.code + ')' : '')),
    look('smtp/templates/' + env.BREVO_DOI_TEMPLATE_ID, x => ({email:x.sender.email})),
    look('account', x => x.plan?.find(p => p.creditsType === 'sendLimit')?.credits ?? 'not stated'),
    look('emailCampaigns?limit=1&excludeHtmlContent=true', () => 'readable'),
    db.prepare("SELECT COUNT(*) AS n FROM print_mails WHERE id NOT LIKE 'test-%' AND at > ?").bind(now - DAY).first()]);
  // Brevo may refuse a test mail to an address that is not a contact on a list.
  const address = await postal(db);
  const box = !to ? 'no address given' : await look('contacts/' + encodeURIComponent(to), x => ({on:x.listIds?.length ? 'yes' : 'no',
    blocked:x.emailBlacklisted ? 'yes, unsubscribed or blocked at Brevo' : x.listUnsubscribed?.includes(Number(env.BREVO_ALERT_LIST_ID)) ? 'yes, unsubscribed from this list' : 'no'}));
  const senders = await look('senders', x => from.email ? !!x.senders?.some(s => s.email === from.email && s.active) : 'not known');
  return answer({state:'dry', live:!print.why, why:print.why || '', people:list.people ?? list, confirmed:list.confirmed ?? list, unsubscribed:list.unsubscribed ?? list, sender_active:senders, test_address_on_a_list:box === 'not readable (404)' ? 'no' : box.on ?? box, test_address_blocked:box === 'not readable (404)' ? 'not known at Brevo' : box.blocked ?? box, left_today:account, campaigns, sent_last_24_hours:sent.n,
    subject:SUBJECT, postal_address:address ? 'set' : 'none yet', html:letter(print.title, address)});
}

// The campaign behind a test stays for a day: Brevo does not say whether a deletion stops a test mail that is still on its way.
// The first signed call after that deletes it. Only a test's own row can lead to a deletion, never a print's.
async function sweep(env, db, now){
  const {results} = await db.prepare("SELECT id, campaign FROM print_mails WHERE id LIKE 'test-%' AND campaign IS NOT NULL AND at < ? ORDER BY at LIMIT 5").bind(now - DAY).all();
  await Promise.all(results.map(async row => {
    try{ await brevo(env, 'emailCampaigns/' + row.campaign, 'DELETE'); }catch(error){ if(error.code !== 404) return; } // still there: the next call tries again
    await db.prepare('UPDATE print_mails SET campaign = NULL WHERE id = ?').bind(row.id).run();
  }));
}

// One test mail to the one address the owner names. The campaign behind it is only used for the test; it is never sent to the list.
async function test(env, db, print, now, to){
  const claim = await db.prepare("INSERT INTO print_mails (id, project, at, last_try) SELECT ?1, 'TEST', ?2, ?2 WHERE (SELECT COUNT(*) FROM print_mails WHERE id LIKE 'test-%' AND project = 'TEST' AND at > ?3) < ?4 " +
      "AND (SELECT COUNT(*) FROM print_mails WHERE id LIKE 'test-%' AND at > ?3) < ?5 RETURNING id")
    .bind('test-' + crypto.randomUUID(), now, now - DAY, TESTS_PER_DAY, TRIES_PER_DAY).first();
  if(!claim) return answer({state:'no', why:'There were already ' + TESTS_PER_DAY + ' tests or ' + TRIES_PER_DAY + ' tries in 24 hours'});
  // Brevo clearly refused (400), so no mail went out: this try does not use up one of the day's tests. Any other failure does; a mail may be on its way.
  const giveBack = () => db.prepare("UPDATE print_mails SET project = 'TEST refused' WHERE id = ?").bind(claim.id).run().catch(() => {});
  const letter = campaign(env, 'TEST ' + claim.id, print.title, await sender(env), await postal(db));
  const {id} = await brevo(env, 'emailCampaigns', 'POST', letter).catch(async error => { if(error.code === 400) await giveBack(); throw Object.assign(error, {step:' while making the test campaign, before any address was looked at'}); });
  const drop = () => brevo(env, 'emailCampaigns/' + id, 'DELETE').catch(() => {});
  const keep = value => db.prepare('UPDATE print_mails SET campaign = ? WHERE id = ?').bind(value, claim.id).run();
  try{ await keep(id); }catch(error){ await drop(); throw error; } // nothing was sent yet
  try{ await brevo(env, 'emailCampaigns/' + id + '/sendTest', 'POST', {emailTo:[to]}); }
  catch(error){
    if(error.code !== 400) throw error;
    await giveBack();
    try{ await brevo(env, 'emailCampaigns/' + id, 'DELETE'); await keep(null); }catch{ /* its number is kept, so it goes later */ } // refused: no mail is on its way
    return answer({state:'no', why:'The mail service refused the test: ' + (error.reason || 'it gave no reason that can be read')});
  }
  return answer({state:'test'});
}

// How the last test went, from Brevo's event log. A test has no number there, so it is found by its subject and time. Only the outcome is passed on, and whether its campaign says the test was sent.
const OUTCOME = {delivered:'delivered', opened:'delivered', clicks:'delivered', loadedByProxy:'delivered', spam:'delivered', bounces:'bounced', hardBounces:'bounced', softBounces:'bounced', invalid:'bounced', blocked:'blocked'};
async function last(env, db, now){
  const row = await db.prepare("SELECT at, campaign FROM print_mails WHERE id LIKE 'test-%' ORDER BY at DESC LIMIT 1").first();
  const days = row && Math.ceil((now - row.at) / DAY) + 1;
  if(!row || days > 90) return answer({state:'last', result:'not known', campaign_says_sent:'not known'});
  const [{events = []}, made] = await Promise.all([brevo(env, 'smtp/statistics/events?limit=2500&sort=desc&days=' + days).catch(() => ({})),
    row.campaign ? brevo(env, 'emailCampaigns/' + row.campaign + '?excludeHtmlContent=true').catch(() => ({})) : {}]);
  const from = Math.floor(row.at / 1000) * 1000; // the log may count in whole seconds
  const mine = events.map(e => ({...e, time:Date.parse(e.date)})).filter(e => e.subject?.includes(SUBJECT) && e.time >= from && e.time < row.at + DAY);
  // More than one mail fits: nothing says which one was the test.
  const one = new Set(mine.map(e => e.messageId + ' ' + e.email)).size === 1;
  const end = one && mine.filter(e => Object.hasOwn(OUTCOME, e.event)).sort((a, b) => b.time - a.time)[0];
  return answer({state:'last', result:end ? OUTCOME[end.event] : 'not known', campaign_says_sent:made.testSent === true ? 'yes' : made.testSent === false ? 'no' : 'not known'});
}

async function send(env, db, id, print, now){
  const old = await db.prepare('SELECT sent_at FROM print_mails WHERE id = ?').bind(id).first();
  if(old?.sent_at) return answer({state:'sent', why:'This print already had its mail'});
  if(print.why) return answer({state:'wait', why:print.why});
  const list = await audience(env);
  if(!list.people) return answer({state:'no', why:'Nobody is on the list'});
  if(list.confirmed < list.people) return answer({state:'wait', why:(list.people - list.confirmed) + ' of ' + list.people + ' on the list do not show as confirmed, so nobody gets a mail'});
  const project = print.project || 'print ' + id; // without a number and a title nothing says it is the same model
  // The print is claimed before anything is made at Brevo, in one step, so two calls at once cannot both go on.
  const row = old
    ? await db.prepare('UPDATE print_mails SET last_try = ?1 WHERE id = ?2 AND sent_at IS NULL AND last_try < ?3 RETURNING *').bind(now, id, now - LEASE).first()
    : await db.prepare("INSERT INTO print_mails (id, project, at, last_try) SELECT ?1, ?2, ?3, ?3 WHERE (SELECT COUNT(*) FROM print_mails WHERE id NOT LIKE 'test-%' AND at > ?4) < ?5 " +
        'AND NOT EXISTS (SELECT 1 FROM print_mails WHERE project = ?2 AND at > ?4) ON CONFLICT (id) DO NOTHING RETURNING *').bind(id, project, now, now - DAY, PER_DAY).first();
  if(!row){
    if(old || await db.prepare('SELECT 1 FROM print_mails WHERE id = ?').bind(id).first()) return answer({state:'wait', why:'A try was just made; the next one is in two minutes'});
    const same = await db.prepare('SELECT 1 FROM print_mails WHERE project = ? AND at > ?').bind(project, now - DAY).first();
    return answer({state:'no', why:same ? 'This model already had a mail in the last 24 hours' : 'There were already ' + PER_DAY + ' mails in 24 hours'});
  }
  const name = 'Live print ' + id;
  let made = row.campaign;
  if(!made && old) // an earlier try may have made it and lost the answer
    made = (await brevo(env, 'emailCampaigns?limit=50&sort=desc&excludeHtmlContent=true')).campaigns?.find(c => c.name === name)?.id;
  made ??= (await brevo(env, 'emailCampaigns', 'POST', campaign(env, name, print.title, await sender(env), await postal(db)))).id;
  await db.prepare('UPDATE print_mails SET campaign = ? WHERE id = ?').bind(made, id).run();
  const look = async () => (await brevo(env, 'emailCampaigns/' + made + '?excludeHtmlContent=true')).status;
  let status = await look();
  if(status === 'draft'){
    await brevo(env, 'emailCampaigns/' + made + '/sendNow', 'POST');
    status = await look().catch(() => 'draft');
    if(status === 'draft') status = 'queued'; // Brevo took it; its own page may be a moment behind
  }
  if(!GONE_OUT.includes(status)) return answer({state:'wait', why:'The mail service holds the mail back' + (/^[a-z_]{1,20}$/i.test(status) ? ' (' + status + ')' : '')});
  await db.prepare('UPDATE print_mails SET sent_at = ? WHERE id = ?').bind(now, id).run();
  return answer({state:'sent', why:''});
}

async function act(env, db, ask, to, now){
  if(ask.mode === 'last') return last(env, db, now);
  const print = await shownPrint(ask.mode === 'send' && typeof ask.project === 'string' ? ask.project : undefined);
  if(ask.mode === 'dry') return dry(env, db, {title:'A new shop print', ...print}, now, to);
  if(!print.title) print.title = 'A new shop print';
  return ask.mode === 'test' ? test(env, db, print, now, to) : send(env, db, ask.print, print, now);
}

export async function onRequest({request, env}){
  const db = env.FORM_REQUESTS;
  if(request.method !== 'POST') return answer({state:'no'}, 405);
  if(!db || !env.BREVO_API_KEY || !env.BREVO_ALERT_LIST_ID || !env.BREVO_DOI_TEMPLATE_ID) return answer({state:'no'}, 503);
  try{
    if(!(Number(request.headers.get('Content-Length') ?? NaN) <= 1000)) return answer({state:'no'}, 413);
    const text = await request.text();
    if(!await signed(request, db, text)) return answer({state:'no'}, 403);
    let ask; try{ ask = JSON.parse(text); }catch{ return answer({state:'no'}, 400); }
    if(!ask || !['send','dry','test','last'].includes(ask.mode) || ask.mode === 'send' && !(typeof ask.print === 'string' && /^[0-9a-f-]{36}$/.test(ask.print))) return answer({state:'no'}, 400);
    const to = ['dry','test'].includes(ask.mode) ? ask.to : undefined;
    if((to !== undefined || ask.mode === 'test') && !(typeof to === 'string' && to.length <= 254 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(to))) return answer({state:'no'}, 400);
    const now = Date.now(), done = await act(env, db, ask, to, now);
    await sweep(env, db, now).catch(() => {});
    return done;
  }catch(error){ return answer({state:'wait', why:'The mail service or the database did not take it' + (error.code ? ' (' + error.code + ')' : '') + (error.step || '')}, 502); }
}
