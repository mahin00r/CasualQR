// Create the next event from a small JSON file, then write its attendee link,
// two QR images and a printable poster into the ignored exports/ folder.
//
//   node tools/event.mjs exports/my-event.json --check
//   node tools/event.mjs exports/my-event.json --local  --origin http://127.0.0.1:8787
//   node tools/event.mjs exports/my-event.json --remote --origin https://casualqr.YOUR-SUBDOMAIN.workers.dev
//
// --check only validates. --local writes to the rehearsal SQLite file used by npm start.
// --dev and --remote go through the project-pinned Wrangler. --remote changes the deployed
// D1 database, so run it only with the owner's confirmation. This tool never reads staff
// credentials or attendee rows, and it refuses while the current check-in is open.
import {randomBytes,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';
import {crc32,deflateSync} from 'node:zlib';
import {initial_,change_} from '../src/logic.js';
import {qr} from './qr-lib.mjs';

const FIELDS=['name','date','venue','menu','labels','skipFirst','required','shortUrl','walkin'];
const secret=()=>randomBytes(24).toString('hex');
function need(ok,message){if(!ok)throw Error(message)}

// The dashboard rules decide what is valid. An open form is created already open.
// A list-based event is created closed so an admin can import the approved list first.
export function planEvent(spec,seed={}){
  need(spec&&typeof spec==='object'&&!Array.isArray(spec),'The event file must hold one JSON object.');
  const unknown=Object.keys(spec).filter(key=>!FIELDS.includes(key));
  need(!unknown.length,'Unknown field in the event file: '+unknown.join(', ')+'. Use name, date, venue, menu, labels, skipFirst, required, shortUrl and walkin.');
  const walkin=spec.walkin===undefined?true:spec.walkin;
  need(typeof walkin==='boolean','Set walkin to true or false.');
  const config=initial_();
  change_(config,[],0,'event',{name:spec.name,date:spec.date,venue:spec.venue,walkin,shortUrl:spec.shortUrl,rev:config.rev});
  change_(config,[],0,'menu',{menu:spec.menu,labels:spec.labels,skipFirst:spec.skipFirst,required:spec.required,rev:config.rev});
  if(walkin)change_(config,[],0,'toggle',{rev:config.rev});
  return {id:seed.id||randomUUID(),token:seed.token||secret(),tag:secret(),
    now:seed.now||Math.floor(Date.now()/1000),config};
}

// Three statements. The first archives the current event only when its check-in is closed.
// The second inserts only when no event is active, so an open event blocks the change.
// Staff permissions carry over, as they do for Start new event in the dashboard.
const quote=value=>"'"+String(value).replace(/'/g,"''")+"'";
export function eventStatements(plan){
  const {id,token,tag,now,config}=plan;
  need(/^[0-9a-f-]{36}$/.test(id)&&/^[0-9a-f]{48}$/.test(token)&&/^[0-9a-f]{48}$/.test(tag)&&Number.isSafeInteger(now),'Invalid event plan.');
  return [
    'UPDATE events SET active=0,write_tag='+quote(tag)+",report_hash=NULL WHERE active=1 AND json_extract(config,'$.open')=0",
    'INSERT INTO events(id,active,config,qr,created_at) SELECT '+quote(id)+',1,json_set('+quote(JSON.stringify(config))+
      ",'$.access',json(COALESCE((SELECT json_extract(config,'$.access') FROM events WHERE write_tag="+quote(tag)+'),'+
      quote(JSON.stringify(config.access))+'))),'+quote(token)+','+now+' WHERE NOT EXISTS(SELECT 1 FROM events WHERE active=1)',
    'SELECT COUNT(*) AS created,(SELECT COUNT(*) FROM events WHERE active=1 AND id<>'+quote(id)+
      ") AS blocked FROM events WHERE active=1 AND id="+quote(id)
  ];
}
function outcome(row){
  need(row&&Number.isInteger(row.created),'The database did not confirm the result. Check the dashboard before retrying.');
  return {created:row.created===1,blocked:row.blocked>0};
}
export function applyLocal(db,plan){
  const results=db.batch(eventStatements(plan).map(sql=>db.prepare(sql)));
  return outcome(results[2].results[0]);
}
function applyWrangler(plan,remote){
  const bin=resolve('node_modules/wrangler/bin/wrangler.js');
  need(existsSync(bin)&&existsSync('wrangler.jsonc'),'Install the pinned Wrangler and create wrangler.jsonc first. See section 5 of CasualQR-Cursor-Deploy.md.');
  const run=spawnSync(process.execPath,[bin,'d1','execute','DB',remote?'--remote':'--local','--json','--yes',
    '--command',eventStatements(plan).join(';\n')],{encoding:'utf8',windowsHide:true,timeout:180000,stdio:['ignore','pipe','pipe']});
  let parsed=null;
  try{
    const text=run.stdout||'',start=text.search(/[[{]/);
    parsed=JSON.parse(text.slice(start));
  }catch{}
  // Wrangler output can repeat the SQL. Never print it, because it holds the event token.
  need(run.status===0&&Array.isArray(parsed),'Wrangler could not run the change'+(remote?'. Check npx wrangler whoami, the D1 binding and that migrations 0001 and 0002 are applied.':
    '. Apply the local migrations with npx wrangler d1 migrations apply DB --local.')+' Nothing is confirmed. Check the dashboard before retrying.');
  const row=parsed.flatMap(part=>part?.results||[]).find(item=>item&&'created' in item);
  return outcome(row);
}

// Only the owner's own site can go into a link or a QR code.
export function siteOrigin(input,mode,workerName=''){
  const text=typeof input==='string'?input.trim().replace(/\/$/,''):'';
  if(mode==='remote'){
    const hit=/^https:\/\/([a-z0-9-]{1,63})\.([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.workers\.dev$/i.exec(text);
    need(hit&&hit[1].toLowerCase()===workerName&&!/^your-(account|subdomain)$/i.test(hit[2]),
      'Give your own permanent Worker root, e.g. --origin https://casualqr.YOUR-SUBDOMAIN.workers.dev');
    return text.toLowerCase();
  }
  need(/^http:\/\/(?:127\.0\.0\.1|localhost):\d{2,5}$/.test(text),'Give the local address, e.g. --origin http://127.0.0.1:8787');
  return text;
}

let encoder=null;
function qrTools(){
  // The same bundled encoder as the dashboard. No external QR service.
  encoder??=runInNewContext(qr+'\n'+readFileSync('src/qr-svg.js','utf8')+
    '\n;({svg:qrsvg,grid(url){const c=new QRCode(0,0);c.addData(url);c.make();const n=c.getModuleCount(),rows=[];'+
    'for(let y=0;y<n;y++){let row="";for(let x=0;x<n;x++)row+=c.isDark(y,x)?"1":"0";rows.push(row)}return rows}})',{},{timeout:5000});
  return encoder;
}
export function qrGrid(url){return Array.from(qrTools().grid(url))}
export function qrSvg(url){return qrTools().svg(url)}

// An 8-bit greyscale PNG with a four-module quiet zone. Built in, no image package.
export function qrPng(url,scale=24){
  const grid=qrGrid(url),side=(grid.length+8)*scale;
  const raw=Buffer.alloc((side+1)*side,255);
  for(let y=0;y<side;y++){
    raw[y*(side+1)]=0;
    const row=grid[Math.floor(y/scale)-4];
    if(!row)continue;
    for(let x=0;x<side;x++)if(row[Math.floor(x/scale)-4]==='1')raw[y*(side+1)+1+x]=0;
  }
  const chunk=(type,body)=>{
    const head=Buffer.alloc(4),tail=Buffer.alloc(4),data=Buffer.concat([Buffer.from(type,'latin1'),body]);
    head.writeUInt32BE(body.length);tail.writeUInt32BE(crc32(data));
    return Buffer.concat([head,data,tail]);
  };
  const header=Buffer.alloc(13);
  header.writeUInt32BE(side,0);header.writeUInt32BE(side,4);header[8]=8;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const dateLabel=date=>new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',
  {weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
// The Worker redirects /j/ plus the first eight token characters to the full attendee link.
export const shortLink=(origin,token)=>origin+'/j/'+token.slice(0,8);
// One self-contained page for A4 printing. No scripts, fonts or images from other sites.
// The QR holds the full link. The short link is printed for people who type it.
export function poster(config,link,short=link){
  const steps=['Scan the code with your phone camera','Enter your name and mobile number',
    config.menu.length===1?'Pick your food and submit':'Pick your food choices and submit'];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${esc(config.name)} | Scan to register</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f6f3;color:#183b34;font:17px/1.5 system-ui,"Segoe UI",Arial,sans-serif}
main{max-width:760px;margin:24px auto;background:#fff;border:1px solid #d6e1db;border-radius:22px;padding:44px 40px;text-align:center}
small{display:inline-block;font-weight:650;letter-spacing:.14em;text-transform:uppercase;background:#c3f575;border-radius:20px;padding:6px 16px;font-size:13px}
h1{font-size:clamp(30px,6vw,50px);line-height:1.1;letter-spacing:-.035em;margin:20px 0 10px;overflow-wrap:anywhere}
.when{font-size:20px;color:#47665e;margin:0;overflow-wrap:anywhere}
svg{display:block;width:min(100%,430px);height:auto;margin:30px auto 22px}
h2{font-size:26px;letter-spacing:-.03em;margin:0 0 14px}
ol{display:inline-block;text-align:left;margin:0 0 26px;padding-left:24px;font-size:19px}li{margin:5px 0}
.link{border-top:1px solid #d6e1db;padding-top:18px;font-size:22px;font-weight:650;color:#183b34;overflow-wrap:anywhere;word-break:break-all}
.link b{display:block;font-size:14px;font-weight:600;color:#47665e;margin-bottom:6px}
@media print{body{background:#fff}main{border:0;margin:0 auto;padding:10mm 8mm}@page{size:A4;margin:12mm}}
</style></head><body><main>
<small>Scan to register</small>
<h1>${esc(config.name)}</h1>
<p class="when">${esc(dateLabel(config.date))} · ${esc(config.venue)}</p>
${qrSvg(link)}
<h2>Register and choose your food</h2>
<ol>${steps.map(step=>'<li>'+esc(step)+'</li>').join('')}</ol>
<div class="link"><b>Cannot scan? Type this in your phone browser</b>${esc(short.replace(/^https?:\/\//,''))}</div>
</main></body></html>
`;
}

export function writeEventFiles(plan,origin,root='exports',suffix=''){
  const link=origin+'/?event='+plan.token,short=shortLink(origin,plan.token);
  const slug=plan.config.name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'event';
  const dir=join(root,plan.config.date+'-'+slug+'-'+plan.id.slice(0,6)+suffix);
  mkdirSync(dir,{recursive:true});
  // The organizer's own short link, when set, is the one printed for typing. The QR always
  // holds the full link, so scanning never depends on another service.
  const custom=plan.config.shortUrl||'';
  const files={'qr.png':qrPng(link),'qr.svg':qrSvg(link),'poster.html':poster(plan.config,link,custom||short),
    'attendee-link.txt':(custom?'Your short link (easy to type)\n'+custom+'\n\nSite short link (same form)\n':'Short link (easy to type)\n')+short+
      '\n\nFull link (same form, used inside the QR)\n'+link+'\n'};
  for(const [name,body] of Object.entries(files))writeFileSync(join(dir,name),body,{flag:'wx'});
  return {link,short,custom,dir,files:Object.keys(files)};
}

export function describe(config){
  const lines=['Event    '+config.name,'Date     '+dateLabel(config.date),'Venue    '+config.venue,
    'Mode     '+(config.walkin?'Open form. Anyone with the link can respond, each phone number once.':
      'Approved list. Created closed. Import the list in the dashboard, then open check-in.')];
  if(config.shortUrl)lines.push('Short    '+config.shortUrl+'  (your own short link, shown on the poster and in Show QR)');
  config.menu.forEach((group,i)=>lines.push((config.labels?.[i]||'Item '+(i+1))+'   '+
    (config.required?.[i]?[...group,'(must choose, no Skip)']:config.skipFirst?.[i]?['Skip',...group]:[...group,'Skip']).join(' | ')));
  return lines.join('\n');
}

// A signed-out request, the same one an attendee's phone sends when the link opens.
async function confirmLink(origin,token){
  try{
    const {version}=JSON.parse(readFileSync('package.json','utf8'));
    const response=await fetch(origin+'/api/form',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),
      headers:{Origin:origin,'Content-Type':'application/json','X-CasualQR':'1','X-CasualQR-Version':version},
      body:JSON.stringify({token})});
    const form=response.ok?await response.json():null;
    if(form&&form.open===true&&Array.isArray(form.menu))return 'Link checked. The public form is open with '+form.menu.length+' food question'+(form.menu.length===1?'':'s')+'.';
    if(response.status===409)return 'The deployed app is a different version from this folder. Deploy the matching release, then open the link.';
    return 'The link did not answer as an open form (HTTP '+response.status+'). Open it on a phone before sharing.';
  }catch{
    return 'Could not reach the site to check the link. Open it on a phone before sharing.';
  }
}

// Read the event that is live now, to make its link, QR and poster again. Reads only.
export function currentLocal(db){
  const row=db.prepare('SELECT id,qr,config FROM events WHERE active=1').first();
  need(row,'There is no current event yet.');
  return {id:row.id,token:row.qr,config:JSON.parse(row.config)};
}
function currentWrangler(remote){
  const bin=resolve('node_modules/wrangler/bin/wrangler.js');
  need(existsSync(bin),'Install the pinned Wrangler first. See section 5 of CasualQR-Cursor-Deploy.md.');
  const run=spawnSync(process.execPath,[bin,'d1','execute','DB',remote?'--remote':'--local','--json','--yes',
    '--command','SELECT id,qr,config FROM events WHERE active=1'],{encoding:'utf8',windowsHide:true,timeout:180000,stdio:['ignore','pipe','pipe']});
  let parsed=null;
  try{const text=run.stdout||'';parsed=JSON.parse(text.slice(text.search(/[[{]/)))}catch{}
  need(run.status===0&&Array.isArray(parsed),'Wrangler could not read the current event. Check npx wrangler whoami and the D1 binding.');
  const row=parsed.flatMap(part=>part?.results||[])[0];
  need(row&&/^[0-9a-f]{48}$/.test(row.qr||''),'There is no current event yet.');
  return {id:row.id,token:row.qr,config:JSON.parse(row.config)};
}
function report(out,origin){
  if(out.custom)console.log('\nYOUR SHORT LINK  (printed on the poster)\n'+out.custom);
  console.log('\n'+(out.custom?'SITE SHORT LINK  (same form)':'SHORT LINK  (easy to type or paste)')+'\n'+out.short);
  console.log('\nFULL ATTENDEE LINK  (same form, inside the QR)\n'+out.link);
  console.log('\nSTAFF SIGN-IN  (dashboard, keep for the team)\n'+origin+'/');
  console.log('\nFiles in '+out.dir+'\n  '+out.files.join('\n  '));
}

async function main(args){
  const usage='Use: node tools/event.mjs EVENT.json --check | --local | --dev | --remote [--origin URL]\n'+
    ' or: node tools/event.mjs --current --local | --dev | --remote --origin URL   (new QR files for the live event)';
  const modes=args.filter(a=>['--check','--local','--dev','--remote'].includes(a));
  const current=args.includes('--current');
  const at=args.indexOf('--origin');
  const originArg=at>=0?args[at+1]:args.find(a=>a.startsWith('--origin='))?.slice(9);
  const named=args.filter((a,i)=>!a.startsWith('--')&&!(at>=0&&i===at+1));
  need(modes.length===1&&named.length===(current?0:1)&&!(current&&modes[0]==='--check'),usage);
  if(current){
    const mode=modes[0].slice(2);
    need(mode==='local'||existsSync('wrangler.jsonc'),'Create wrangler.jsonc with npm run configure first.');
    const origin=siteOrigin(originArg,mode==='remote'?'remote':'local',mode==='remote'?JSON.parse(readFileSync('wrangler.jsonc','utf8')).name:'');
    let plan;
    if(mode==='local'){
      const {localDatabase}=await import('./db.mjs');
      need(existsSync('.local/test.sqlite'),'There is no saved local rehearsal yet.');
      const db=localDatabase('.local/test.sqlite');
      try{plan=currentLocal(db)}finally{db.close()}
    }else plan=currentWrangler(mode==='remote');
    console.log(describe(plan.config));
    console.log('\nCheck-in is '+(plan.config.open?'open':'closed')+'. Nothing in the database was changed.');
    const time=new Date(Date.now()+21600000).toISOString().slice(11,19).replace(/:/g,'');
    report(writeEventFiles(plan,origin,'exports','-links-'+time),origin);
    return;
  }
  const file=named[0];
  let spec;
  try{spec=JSON.parse(readFileSync(file,'utf8').replace(/^\ufeff/,''))}
  catch{throw Error('Could not read '+file+' as JSON. Save it as UTF-8 text.')}
  const plan=planEvent(spec),mode=modes[0].slice(2);
  console.log(describe(plan.config));
  if(mode==='check'){console.log('\nValid. Nothing was created or changed.');return}

  need(['check','local'].includes(mode)||existsSync('wrangler.jsonc'),
    'Create wrangler.jsonc with npm run configure first. See section 5 of CasualQR-Cursor-Deploy.md.');
  const worker=mode==='remote'?JSON.parse(readFileSync('wrangler.jsonc','utf8')).name:'';
  const origin=siteOrigin(originArg,mode==='remote'?'remote':'local',worker);
  let result;
  if(mode==='local'){
    const {localDatabase}=await import('./db.mjs');
    mkdirSync('.local',{recursive:true});
    const db=localDatabase('.local/test.sqlite');
    try{result=applyLocal(db,plan)}finally{db.close()}
  }else result=applyWrangler(plan,mode==='remote');
  if(!result.created){
    throw Error(result.blocked?
      'Check-in is still open for the current event. Close it in the dashboard, export what you need, then run this again. Nothing was changed.':
      'The new event was not created. Refresh the dashboard to see the current event before retrying.');
  }
  const out=writeEventFiles(plan,origin);
  console.log('\nCreated in the '+(mode==='remote'?'deployed D1 database':mode==='dev'?'Wrangler dev database':'local rehearsal database')+
    '. '+(plan.config.open?'Check-in is open.':'Check-in is closed.')+' Any earlier event is archived and its link no longer works.');
  report(out,origin);
  if(mode==='remote')console.log('\n'+await confirmLink(origin,plan.token));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{await main(process.argv.slice(2))}
  catch(error){
    console.error(error.message||'Could not create the event.');
    process.exitCode=1;
  }
}
