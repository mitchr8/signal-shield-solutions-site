import {sendUnsent} from './submit.js';

// Called every 5 minutes by a timer. Gives nothing away and takes nothing in: it only mails what is waiting.
export async function onRequestPost({env}){
  try{ await sendUnsent(env); return new Response(null, {status:204}); }
  catch{ return new Response(null, {status:503}); }
}
