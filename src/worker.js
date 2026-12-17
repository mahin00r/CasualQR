import {initial_,check_,view_,change_,permissions_,summary_,arrival_,adjustments_,adjust_,mark_,remove_,need_,InputFailure} from './logic.js';
import {VERSION} from './version.js';
const IDS=['1001','1002','2001','2002'];
const SESSION=8*3600;
const serialize=JSON.stringify;
const hex=arr=>[...arr].map(b=>b.toString(16).padStart(2,'0')).join('');
const token=()=>hex(crypto.getRandomValues(new Uint8Array(24)));
async function digest(s){
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
}
class Failure extends Error{
  constructor(status,msg){super(msg);this.status=status}
}
function ensure(ok,status,msg){if(!ok)throw new Failure(status,msg)}
const stale='This event changed. Refresh and try again.';
const authError='Invalid ID or password, or session expired. Sign in again.';
const query=(db,sql,...args)=>args.length?db.prepare(sql).bind(...args):db.prepare(sql);
const changed=r=>ensure(r.meta.changes===1,409,stale);
const seconds=()=>Math.floor(Date.now()/1000);
function reply(result,status=200,headers={}){
  return Response.json(result,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Strict-Transport-Security':'max-age=31536000',...headers}});
}
// Plain http is only for the rehearsal server on this computer.
const localHttp=url=>url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname);
function sessionCookie(url,value,ttl){
  return 'cq_session='+value+'; Path=/; Max-Age='+ttl+'; HttpOnly; SameSite=Strict'+(localHttp(url)?'':'; Secure');
}
async function throttle(request,db,label,limit){
  const now=seconds(),block=Math.floor(now/300);
  const ip=request.headers.get('cf-connecting-ip')||'local';
  const bucket=await digest(label+':'+block+':'+ip);
  const current=await query(db,'SELECT hits FROM attempts WHERE bucket=?',bucket).first();
  ensure(!current||current.hits<limit,429,'Please wait a few minutes and try again.');
  const result=await query(db,'INSERT INTO attempts(bucket,expires,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,(block+1)*300).first();
  ensure(result.hits<=limit,429,'Please wait a few minutes and try again.');
}
function same(a,b){
  if(a.length!==b.length)return false;
  let diff=0;
  for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
function credentials(env){
  ensure(/^([a-f0-9]{64}:){3}[a-f0-9]{64}$/.test(env.STAFF||''),503,'Staff credentials have not been configured.');
  return env.STAFF.split(':');
}
async function startSession(req,env,p){
  const db=env.DB,verifiers=credentials(env);
  await throttle(req,db,'login',24);
  const slot=IDS.indexOf(p.id);
  // Only accept passwords in the shapes the offline setup tool produces: ten random
  // look-alike-free characters, or the 32-character form issued before 1.2.0.
  const pw=typeof p.password==='string'?p.password:'';
  const input=await digest('CasualQR:'+IDS[slot]+':'+pw);
  ensure(slot>=0&&/^(?:[a-hjkmnp-z2-9]{10}|[A-Za-z0-9_-]{32})$/.test(pw)&&same(verifiers[slot],input),401,authError);
  const now=seconds(),raw=token();
  await db.batch([
    query(db,'DELETE FROM sessions WHERE expires<=?',now),
    query(db,'DELETE FROM attempts WHERE expires<=?',now),
    query(db,'INSERT OR IGNORE INTO events(id,active,config,qr,created_at) VALUES(?,1,?,?,?)',crypto.randomUUID(),serialize(initial_()),token(),now)
  ]);
  const event=await load(db);
  ensure(event.s.access[slot-2]?.attendance||event.s.access[slot-2]?.orders||slot<2,403,'Account disabled. Contact an admin.');
  await query(db,'INSERT INTO sessions(hash,slot,fingerprint,expires) VALUES(?,?,?,?)',await digest(raw),slot,await digest(input),now+SESSION).run();
  return reply(view(event,slot,new URL(req.url)),200,{'Set-Cookie':sessionCookie(new URL(req.url),raw,SESSION)});
}
async function sessionHash(req){
  const value=/(?:^|;\s*)cq_session=([a-f0-9]{48})(?:;|$)/.exec(req.headers.get('cookie')||'');
  return value?digest(value[1]):'';
}
async function staff(req,env){
  const sig=await sessionHash(req);
  ensure(sig,401,authError);
  const saved=await query(env.DB,'SELECT slot,fingerprint FROM sessions WHERE hash=? AND expires>?',sig,seconds()).first();
  ensure(saved&&saved.fingerprint===await digest(credentials(env)[saved.slot]),401,authError);
  return saved.slot;
}
function row(r){
  return [String(r.person_id),r.name,r.registered_phone,r.kind,r.status,r.submitted_at,r.phone,r.item1,r.item2,r.item3,r.flag,r.email||'',r.mark?'1':''];
}
// Read configuration and attendee rows from one consistent D1 batch.
async function load(db,selector='active=1',args=[]){
  const [head,records,changes]=await db.batch([
    query(db,'SELECT id,config,qr FROM events WHERE '+selector,...args),
    query(db,'SELECT * FROM attendees WHERE event_id=(SELECT id FROM events WHERE '+selector+') ORDER BY person_id',...args),
    query(db,'SELECT item,choice,delta FROM adjustments WHERE event_id=(SELECT id FROM events WHERE '+selector+')',...args)
  ]);
  const e=head.results[0];
  ensure(e,404,'Event unavailable. Ask the organizer for the latest link.');
  const s=JSON.parse(e.config),rows=records.results.map(row),adjust=adjustments_(s,changes.results);
  // A quantity change can never take an option below zero, also after responses are removed.
  const counted=summary_(s,rows).items;
  adjust.forEach((group,i)=>group.forEach((delta,k)=>{group[k]=Math.max(delta,-counted[i][k])}));
  return {id:e.id,qr:e.qr,s,rows,adjust};
}
function metadata(e){
  return {eventId:e.id,version:VERSION,generatedAt:new Date().toISOString()};
}
// The short address is /j/ plus the first eight characters of the event token. It is
// easier to type at the venue and only ever leads to the same public form.
const SHORT=8;
function view(e,slot,url){
  const v=view_(e.s,e.rows,slot,e.adjust.flatMap((group,item)=>group.map((delta,choice)=>({item,choice,delta}))));
  if(v.rights.attendance){v.url=url.origin+'/?event='+e.qr;v.short=url.origin+'/j/'+e.qr.slice(0,SHORT)}
  return {...v,...metadata(e)};
}
function notice(status,text){
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<meta name="robots" content="noindex,nofollow"><title>CasualQR</title>'+
    '<p style="font:18px/1.5 system-ui,sans-serif;max-width:30em;margin:15vh auto;padding:0 20px;color:#202322">'+text+'</p></html>',
    {status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'X-Frame-Options':'DENY','Strict-Transport-Security':'max-age=31536000',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
async function shortLink(req,url,db){
  if(!['GET','HEAD'].includes(req.method))return notice(405,'Open this link in a browser.');
  if(url.protocol==='http:'&&!localHttp(url))return Response.redirect('https://'+url.host+url.pathname,301);
  const inactive='This link is not active. Ask the organizer for the current link or QR code.';
  const code=new RegExp('^/j/([0-9a-f]{'+SHORT+'})/?$').exec(url.pathname.toLowerCase());
  if(!code)return notice(404,inactive);
  // Generous for a venue sharing one Wi-Fi address, small enough to make guessing codes pointless.
  try{await throttle(req,db,'short',600)}catch{return notice(429,'Too many requests from this network. Wait a few minutes and try again.')}
  const event=await query(db,'SELECT qr FROM events WHERE active=1 AND substr(qr,1,'+SHORT+')=?',code[1]).first();
  if(!event)return notice(404,inactive);
  return new Response(null,{status:302,headers:{Location:url.origin+'/?event='+event.qr,'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'Strict-Transport-Security':'max-age=31536000'}});
}
async function report(req,db){
  const raw=/^Bearer ([a-f0-9]{48})$/.exec(req.headers.get('authorization')||'');
  ensure(raw,401,'A report token is required.');
  const e=await load(db,'report_hash=? AND active=1',[await digest(raw[1])]);
  const {name,venue,date,menu,open,labels}=e.s;
  // The spreadsheet report keeps the original eleven columns. The optional email stays in the app.
  // Question names and staff changes to quantities let the sheet show the same final numbers as Orders.
  return reply({...metadata(e),name,venue,date,menu,open,...(labels?{labels}:{}),adjust:e.adjust,
    rows:e.rows.map(r=>r.slice(0,11)),totals:summary_(e.s,e.rows)});
}
function dhaka(){
  // Bangladesh is UTC+06:00 year-round.
  return new Date(Date.now()+21600000).toISOString().slice(0,19).replace('T',' ');
}
const live="active=1 AND id=? AND json_extract(config,'$.rev')=? AND json_extract(config,'$.open')=1";
async function submit(db,p){
  const selector='qr=? AND active=1';
  const e=await load(db,selector,[p.token]);
  const r=check_(e.s,e.rows,p,dhaka());
  if(!r)return reply({ok:true});
  const args=[e.id,e.s.rev];
  // A conditional claim protects the approved seat. The partial unique index
  // prevents a second request with the same phone from ordering twice.
  if(r[3]==='Participant'){
    const claim=await query(db,'UPDATE OR IGNORE attendees SET status=?,submitted_at=?,phone=?,item1=?,item2=?,item3=?,email=? WHERE event_id=? AND person_id=? AND phone=\'\' AND EXISTS(SELECT 1 FROM events WHERE '+live+')',
      ...r.slice(4,10),r[11],e.id,Number(r[0]),...args).run();
    if(claim.meta.changes===1)return reply({ok:true});
    // The approved seat went to another request. Record this person as a new arrival.
    [r[3],r[4],r[10]]=arrival_(e.s,false,'Seat already claimed');
  }
  // The logic decides the list and status. An open form saves a confirmed guest,
  // a list-based event saves an unlisted arrival whose order stays on hold.
  const add=await query(db,
    'INSERT OR IGNORE INTO attendees(event_id,person_id,name,kind,status,submitted_at,phone,item1,item2,item3,flag,email) '+
    'SELECT ?,COALESCE((SELECT MAX(person_id) FROM attendees WHERE event_id=?),0)+1,?,?,?,?,?,?,?,?,?,? '+
    'WHERE EXISTS(SELECT 1 FROM events WHERE '+live+') AND (SELECT COUNT(*) FROM attendees WHERE event_id=?)<500',
    e.id,e.id,r[1],r[3],r[4],...r.slice(5,12),...args,e.id).run();
  if(!add.meta.changes){
    const already=await query(db,'SELECT 1 FROM attendees WHERE event_id=? AND phone=?',e.id,r[6]).first();
    ensure(already,409,'Check-in changed or reached capacity. Ask the host.');
  }
  return reply({ok:true});
}
async function publicForm(req,db,p,a){
  ensure(typeof p.token==='string'&&/^[0-9a-f]{48}$/.test(p.token),404,'Invalid event link.');
  if(a==='check'){
    await throttle(req,db,'check',450);
    return submit(db,p);
  }
  const event=await query(db,'SELECT config FROM events WHERE active=1 AND qr=?',p.token).first();
  ensure(event,404,'Invalid event link.');
  const {name,date,venue,open,menu,rev,walkin,labels,skipFirst,required}=JSON.parse(event.config);
  return reply({name,date,venue,open,menu,rev,walkin:walkin===true,...(labels?{labels}:{}),...(skipFirst?{skipFirst}:{}),...(required?{required}:{})});
}
// A staff correction to the quantity to order. It does not touch the event revision, so
// attendee forms that are open keep working, and the change is added in the database so
// two people tapping at once are both counted.
async function adjust(db,e,slot,p,url){
  ensure(permissions_(e.s,slot).adjust,403,'This account cannot change order quantities.');
  ensure(e.id===p.eventId,409,stale);
  const step=adjust_(e.s,e.rows,slot,e.adjust,p);
  const result=await query(db,
    'INSERT INTO adjustments(event_id,item,choice,delta,changed_by,changed_at) SELECT ?,?,?,?,?,? '+
    'WHERE EXISTS(SELECT 1 FROM events WHERE id=? AND active=1) '+
    'ON CONFLICT(event_id,item,choice) DO UPDATE SET delta=delta+excluded.delta,changed_by=excluded.changed_by,changed_at=excluded.changed_at '+
    'WHERE delta+excluded.delta BETWEEN ? AND 999',
    e.id,step.item,step.choice,step.by,IDS[slot],dhaka(),e.id,step.floor).run();
  ensure(result.meta.changes===1,409,'The quantity changed. Refresh and try again.');
  return reply(view(await load(db),slot,url));
}
// Flag or unflag one person. Like a quantity change, it leaves the event revision alone.
const current='EXISTS(SELECT 1 FROM events WHERE id=? AND active=1)';
async function mark(db,e,slot,p,url){
  ensure(permissions_(e.s,slot).attendance,403,'This account cannot flag people.');
  ensure(e.id===p.eventId,409,stale);
  const id=mark_(e.s,e.rows,slot,p);
  changed(await query(db,'UPDATE attendees SET mark=? WHERE event_id=? AND person_id=? AND '+current,p.on?1:0,e.id,Number(id),e.id).run());
  return reply(view(await load(db),slot,url));
}
// Admins remove chosen responses. Each one is first copied to the removed table with who
// removed it and when, then a walk-in or guest row is deleted and a person from the imported
// list goes back to waiting. The phone can then submit again.
async function remove(db,e,slot,p,url){
  ensure(slot<2,403,'An admin must perform this action.');
  ensure(e.id===p.eventId,409,stale);
  const before=e.adjust.map(group=>group.slice());
  const targets=remove_(e.s,e.rows,slot,p.ids),when=dhaka(),jobs=[];
  for(const t of targets){
    const who=[e.id,Number(t.id),e.id];
    jobs.push(query(db,'INSERT INTO removed(event_id,person_id,name,kind,status,submitted_at,phone,item1,item2,item3,flag,email,removed_by,removed_at) '+
      'SELECT event_id,person_id,name,kind,status,submitted_at,phone,item1,item2,item3,flag,email,?,? FROM attendees WHERE event_id=? AND person_id=? AND '+current,
      IDS[slot],when,...who));
    jobs.push(t.roster?
      query(db,"UPDATE attendees SET status='',submitted_at='',phone='',item1='',item2='',item3='',flag='',email='',mark=0 WHERE event_id=? AND person_id=? AND "+current,...who):
      query(db,'DELETE FROM attendees WHERE event_id=? AND person_id=? AND '+current,...who));
  }
  // Fewer responses can leave an earlier minus larger than the count. Bring it back to the count.
  const counted=summary_(e.s,e.rows).items;
  before.forEach((group,i)=>group.forEach((delta,k)=>{
    if(delta<0)jobs.push(query(db,'UPDATE adjustments SET delta=? WHERE event_id=? AND item=? AND choice=? AND delta<?',-counted[i][k],e.id,i,k,-counted[i][k]));
  }));
  await db.batch(jobs);
  return reply(view(await load(db),slot,url));
}
const fresh="id=? AND active=1 AND json_extract(config,'$.rev')=?";
async function edit(db,e,slot,a,p,url){
  ensure(slot<2,403,'An admin must perform this action.');
  ensure(e.id===p.eventId&&e.s.rev===p.rev,409,stale);
  const guard=[e.id,p.rev],tag=token();
  if(a==='new'){
    need_(!e.s.open,'Close the current event first.');
    const next=initial_();
    change_(next,[],slot,'event',{...p,rev:0});
    next.access=e.s.access;
    const result=await db.batch([
      query(db,'UPDATE events SET active=0,write_tag=?,report_hash=NULL WHERE '+fresh,tag,...guard),
      query(db,'INSERT INTO events(id,active,config,qr,created_at) SELECT ?,1,?,?,? WHERE EXISTS(SELECT 1 FROM events WHERE id=? AND write_tag=?)',
        crypto.randomUUID(),serialize(next),token(),seconds(),e.id,tag)
    ]);
    changed(result[1]);
  }else if(a==='report'){
    const raw=token();
    changed(await query(db,'UPDATE events SET report_hash=? WHERE '+fresh,await digest(raw),...guard).run());
    return reply({url:url.origin+'/api/report',token:raw});
  }else{
    const target=change_(e.s,e.rows,slot,a,p);
    if(a==='approve'){
      changed(await query(db,
        "UPDATE attendees SET kind='Guest',status='Present',flag='',approved_by=?,approved_at=? WHERE event_id=? AND person_id=? AND kind='Unlisted' AND EXISTS(SELECT 1 FROM events WHERE "+fresh+')',
        IDS[slot],dhaka(),e.id,Number(target[0]),...guard).run());
    }else{
      const lock=['menu','import'].includes(a)?" AND NOT EXISTS(SELECT 1 FROM attendees WHERE event_id=events.id AND phone<>'')":'';
      const jobs=[query(db,'UPDATE events SET config=?,write_tag=? WHERE '+fresh+lock,serialize(e.s),tag,...guard)];
      if(a==='import'){
        // The tag is private to this batch. A stale import cannot erase a newer roster.
        jobs.push(query(db,'DELETE FROM attendees WHERE event_id=? AND EXISTS(SELECT 1 FROM events WHERE id=? AND write_tag=?)',e.id,e.id,tag));
        jobs.push(query(db,
          'INSERT INTO attendees(event_id,person_id,name,registered_phone,kind) '+
          "SELECT ?,j.key+1,json_extract(j.value,'$[1]'),json_extract(j.value,'$[2]'),'Participant' FROM json_each(?) j "+
          'WHERE EXISTS(SELECT 1 FROM events WHERE id=? AND write_tag=?)',e.id,serialize(e.rows),e.id,tag));
      }
      if(a==='menu'){
        // Quantity corrections belong to the options of the old menu.
        jobs.push(query(db,'DELETE FROM adjustments WHERE event_id=? AND EXISTS(SELECT 1 FROM events WHERE id=? AND write_tag=?)',e.id,e.id,tag));
      }
      if(a==='access'){
        jobs.push(query(db,'DELETE FROM sessions WHERE slot IN (2,3) AND EXISTS(SELECT 1 FROM events WHERE id=? AND write_tag=?)',e.id,tag));
      }
      const results=await db.batch(jobs);
      changed(results[0]);
    }
  }
  return reply(view(await load(db),slot,url));
}
async function handle(req,env){
  const url=new URL(req.url),db=env.DB;
  if(url.pathname.startsWith('/j/'))return shortLink(req,url,db);
  if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
  const a=url.pathname.slice(5);
  // A deployed site also answers on http. Refuse it before reading a name, phone, password or token.
  ensure(url.protocol==='https:'||localHttp(url),403,'Open the link that starts with https:// and try again.');
  if(a==='report'&&req.method==='GET')return report(req,db);
  ensure(req.method==='POST'&&req.headers.get('X-CasualQR')==='1'&&req.headers.get('origin')===url.origin,403,'Open CasualQR directly and retry.');
  ensure(req.headers.get('x-casualqr-version')===VERSION,409,'CasualQR was updated. Reload this page before continuing.');
  ensure(req.headers.get('content-type')?.split(';')[0]==='application/json',415,'Expected a JSON request.');
  ensure(Number(req.headers.get('content-length')||0)<=160000,413,'File too large.');
  const body=await req.text();
  ensure(body.length<=160000,413,'File too large.');
  let p;
  try{p=JSON.parse(body)}catch{throw new Failure(400,'Invalid JSON.')}
  need_(p&&typeof p==='object'&&!Array.isArray(p),'Invalid request.');
  if(a==='form'||a==='check')return publicForm(req,db,p,a);
  if(a==='login')return startSession(req,env,p);
  if(a==='logout'){
    await query(db,'DELETE FROM sessions WHERE hash=?',await sessionHash(req)).run();
    return reply({ok:true},200,{'Set-Cookie':sessionCookie(url,'',0)});
  }
  const slot=await staff(req,env);
  const e=await load(db);
  permissions_(e.s,slot);
  if(a==='read')return reply(view(e,slot,url));
  if(a==='adjust')return adjust(db,e,slot,p,url);
  if(a==='mark')return mark(db,e,slot,p,url);
  if(a==='remove')return remove(db,e,slot,p,url);
  return edit(db,e,slot,a,p,url);
}
export default {
  async fetch(req,env){
    try{return await handle(req,env)}
    catch(err){
      if(err instanceof Failure||err instanceof InputFailure)return reply({error:err.message},err.status||400);
      return reply({error:'The server could not save or load this request. Retry with the same phone or ask the organizer.'},503);
    }
  }
};
