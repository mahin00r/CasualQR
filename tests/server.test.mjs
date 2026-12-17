import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {localDatabase} from '../tools/db.mjs';
import {generate} from '../tools/credentials.mjs';
import {VERSION} from '../src/version.js';
import worker from '../src/worker.js';
import {DOMParser} from './xml-test-adapter.mjs';

const origin='https://casualqr.example.workers.dev';
const ids=['1001','1002','2001','2002'];
const parseCSV=runInNewContext(readFileSync('src/csv.js','utf8')+'\nparseCSV');
function setup(t){
 const DB=localDatabase();t.after(()=>DB.close());
 const passwords=ids.map(()=>randomBytes(24).toString('base64url'));
 const STAFF=ids.map((id,i)=>createHash('sha256').update('CasualQR:'+id+':'+passwords[i]).digest('hex')).join(':');
 async function api(a,p={},cookie='',want=200,extra={}){
   const req=new Request(origin+'/api/'+a,{method:'POST',headers:{origin,cookie,'X-CasualQR':'1','X-CasualQR-Version':VERSION,'content-type':'application/json',...extra},body:JSON.stringify(p)});
   const response=await worker.fetch(req,{DB,STAFF});
   const data=await response.json();
   assert.equal(response.status,want,a+': '+(data.error||'unexpected status'));
   return {data,cookie:response.headers.get('set-cookie')?.split(';')[0],headers:response.headers}
 }
 async function login(i,status=200){return api('login',{id:ids[i],password:passwords[i]},'',status)}
 async function report(token,want=200){
   const req=new Request(origin+'/api/report',{headers:{authorization:'Bearer '+token}});
   const res=await worker.fetch(req,{DB,STAFF});assert.equal(res.status,want);
   return res.json()
 }
 return {api,login,report,DB}
}
const rev=d=>({eventId:d.eventId,rev:d.rev});
const info={name:'CasualQR practice meetup',date:'2026-12-17',venue:'Dhaka'};
const sample=()=>parseCSV(readFileSync('sample-luma.csv','utf8')).list;
async function begin(t,list=sample(),source=null){
 const x=setup(t),{cookie,data}=await x.login(0);
 const edit=async (a,p,d,want=200)=>(await x.api(a,{...p,...rev(d)},cookie,want)).data;
 const s=await edit('event',info,data);
 const imported=await edit('import',{list,source},s);
 const open=await edit('toggle',{},imported);
 const token=new URL(open.url).searchParams.get('event');
 const check=async(name,phone,food=open.menu.map(g=>g[0]),want=200)=>(await x.api('check',{token,rev:open.rev,name,phone,food},'',want)).data;
 const read=async()=>(await x.api('read',{},cookie)).data;
 return {...x,cookie,edit,open,check,read,token}
}
test('Authentication, logout, CSRF checks, disabled co-admin and access revocation',async t=>{
 const {login,api}=setup(t);
 await api('read',{},'',401);
 await api('read',{},'',409,{'X-CasualQR-Version':'older'});
 await api('login',{id:'1001',password:'bad'},'',401);
 const owner=await login(0);
 assert.match(owner.headers.get('set-cookie'),/HttpOnly; SameSite=Strict; Secure/);
 const c=await login(2);
 await api('read',{},c.cookie,403,{origin:'https://other.example'});
 await api('toggle',rev(owner.data),c.cookie,403);
 await api('access',{...rev(owner.data),access:[{},{orders:true}]},owner.cookie);
 await api('read',{},c.cookie,401);await login(2,403);
 const limited=await login(3);assert.equal(limited.data.orderNames,undefined);
 assert.equal(limited.data.rows,undefined);assert.equal(limited.data.url,undefined);
 await api('logout',{},owner.cookie);await api('read',{},owner.cookie,401)
});
test('Private reports, approval, per-choice names, role checks, import locks and clean rollover',async t=>{
 const x=await begin(t);
 const {open,api,edit,token,read,check,login,report}=x;
 assert.equal(open.rows.length,5);
 const form=(await api('form',{token})).data;
 assert(!form.rows&&!form.access&&!form.orderNames&&!form.rights);
 await api('form',{token:'invalid'},'',404);
 await edit('import',{list:sample()},open,400);
 const receipt=await check('Nadia Islam','01700000048');
 assert.deepEqual(receipt,{ok:true});
 await check('Nadia Islam','+8801700000048');
 await check('Nusrat Jahan','01700000003',['Veg wrap','Water','Cookie']);
 await check('Rafi Ahmed','01700000005',['Veg wrap','Water','']);
 await check('Tania Noor','01700000011',['','Water','Fruit cup']);
 await check('Guest Example','01700000009');
 await check('Pending Example','01700000006',['Veg wrap','','Brownie']);
 const now=await read();
 assert.equal(now.totals.heldItems[0][0],1);assert.equal(now.totals.heldItems[0][3],1);
 assert.equal(now.totals.count,4);assert.equal(now.totals.hold,2);
 const id=now.rows.find(r=>r[1]==='Guest Example')[0];
 await api('approve',{...rev(now),id},(await login(2)).cookie,403);
 const approved=await edit('approve',{id},now);
 assert.equal(approved.totals.heldItems[0][0],0);assert.equal(approved.totals.heldItems[0][3],1);
 assert.equal(approved.totals.count,5);assert.equal(approved.totals.hold,1);
 const counter=(await login(3)).data;
 assert(!counter.rows&&!counter.url&&!counter.access);
 assert.equal(counter.orderNames[0][0].length,2);
 assert.equal(counter.orderNames[0][0][1].name,'Guest Example');
 assert(!JSON.stringify(counter).includes('01700000009'));
 const oldToken=await edit('report',{},approved);
 const current=await edit('report',{},approved);
 await report(oldToken.token,404);
 const exported=await report(current.token);
 assert.equal(exported.totals.count,5);assert(!exported.access&&!exported.url);
 const pages=runInNewContext(readFileSync('reporting/Code.gs','utf8')+'\nreportPages_', {Utilities:{formatDate:()=> '2026-12-17 18:00:00'}});
 assert.ok(pages(exported,'test'));
 const makeExcel=runInNewContext(readFileSync('src/excel.js','utf8')+'\neventWorkbook',{TextEncoder});
 const workbook=makeExcel(approved);
 assert.equal(workbook[0],80);assert.equal(workbook[1],75);
 if(process.env.CASUALQR_SAMPLE_FILE)writeFileSync(process.env.CASUALQR_SAMPLE_FILE,workbook);
 const closed=await edit('toggle',{},approved);
 await check('Late arrival','01700000038',['','',''],400);
 await edit('import',{list:sample()},closed,400);
 await edit('menu',{menu:closed.menu},closed,400);
 const next=await edit('new',{...info,name:'Next practice'},closed);
 assert.equal(next.rows.length,0);assert.notEqual(next.url,open.url);
 await api('form',{token},'',404);await report(current.token,404);
 await edit('toggle',{},closed,409);
});
test('100 submissions and 100 retries through the Worker handler, local SQLite',async t=>{
 const list=Array.from({length:100},(_,i)=>({name:'Example '+i,phone:'01700000'+String(i).padStart(3,'0')}));
 const {check,read}=await begin(t,list);
 await Promise.all([...list,...list].map(e=>check(e.name,e.phone)));
 const d=await read();assert.equal(d.rows.length,100);assert.equal(d.totals.count,100);
 assert.equal(d.orderNames[1][0].length,100);
});
test('Two staff members changing the same revision cannot overwrite one another',async t=>{
 const x=setup(t),a=await x.login(0),b=await x.login(1);
 await x.api('event',{...info,...rev(a.data)},a.cookie);
 await x.api('event',{...info,...rev(b.data)},b.cookie,409);
});
test('Ten-character generated passwords sign in. Other shapes are refused before the verifier is compared',async t=>{
 const DB=localDatabase();t.after(()=>DB.close());
 const made=generate();
 const sign=async(id,password)=>{
   const req=new Request(origin+'/api/login',{method:'POST',headers:{origin,'X-CasualQR':'1','X-CasualQR-Version':VERSION,'content-type':'application/json'},body:JSON.stringify({id,password})});
   return (await worker.fetch(req,{DB,STAFF:made.STAFF})).status;
 };
 for(let i=0;i<4;i++)assert.equal(await sign(made.ids[i],made.passwords[i]),200);
 const pw=made.passwords[0];
 // Wrong account, wrong case, cut short, padded, look-alike characters, non-text and empty input.
 for(const bad of [made.passwords[1],pw.toUpperCase(),pw.slice(0,9),pw+'a',' '+pw,pw.slice(0,9)+'0',pw.slice(0,9)+'l','a'.repeat(10),'',null,12345,[pw]])
   assert.equal(await sign('1001',bad),401);
 assert.equal(await sign('1001',pw),200);
});
test('Plain http on a deployed site is refused before any name, phone, password or token is read',async t=>{
 const x=await begin(t);
 const send=async(base,path,init={})=>{
   const res=await worker.fetch(new Request(base+path,{method:'POST',body:'{}',...init,
     headers:{origin:base,'X-CasualQR':'1','X-CasualQR-Version':VERSION,'content-type':'application/json',...init.headers}}),{DB:x.DB,STAFF:'unused'});
   return {status:res.status,text:await res.text(),hsts:res.headers.get('strict-transport-security')};
 };
 const plain='http://casualqr.example.workers.dev';
 const person=JSON.stringify({token:x.token,rev:x.open.rev,name:'Nadia Islam',phone:'01700000048',food:x.open.menu.map(g=>g[0])});
 for(const [path,init] of [['/api/form',{body:JSON.stringify({token:x.token})}],['/api/check',{body:person}],
   ['/api/login',{body:JSON.stringify({id:'1001',password:'a'.repeat(10)})}],['/api/read',{headers:{cookie:x.cookie}}],
   ['/api/report',{method:'GET',body:undefined,headers:{authorization:'Bearer '+'ab'.repeat(24)}}]]){
   const r=await send(plain,path,init);
   assert.equal(r.status,403,path);assert.match(r.text,/https:\/\//);assert.doesNotMatch(r.text,/Nadia|menu|rows/);
 }
 // Nothing was saved by the refused submission, and a signed-in cookie gave nothing away.
 assert.ok((await x.read()).rows.every(r=>!r[4]));
 // The same requests over https work, and every API answer tells the browser to stay on https.
 const secure=await send(origin,'/api/form',{body:JSON.stringify({token:x.token})});
 assert.equal(secure.status,200);assert.equal(secure.hsts,'max-age=31536000');
 assert.equal((await send(origin,'/api/check',{body:person})).status,200);
 // Only this computer's rehearsal server may use http.
 for(const local of ['http://127.0.0.1:8787','http://localhost:8787'])assert.equal((await send(local,'/api/form',{body:JSON.stringify({token:x.token})})).status,200);
 for(const other of ['http://192.168.0.5:8787','http://127.0.0.1.example.com','http://localhost.example.com'])
   assert.equal((await send(other,'/api/form',{body:JSON.stringify({token:x.token})})).status,403);
});
test('Short link leads only to the current event form. Wrong, old and guessed codes get a plain notice',async t=>{
 const x=await begin(t),code=x.token.slice(0,8);
 const visit=async(address,init={})=>{
   const res=await worker.fetch(new Request(address,{redirect:'manual',...init}),{DB:x.DB,STAFF:'unused'});
   return {status:res.status,to:res.headers.get('location'),type:res.headers.get('content-type')||'',text:await res.text()};
 };
 // Staff with the QR see the short link. The café account without attendance access does not.
 assert.equal(x.open.short,origin+'/j/'+code);
 assert.equal((await x.login(2)).data.short,origin+'/j/'+code);
 assert.equal((await x.login(3)).data.short,undefined);
 for(const path of ['/j/'+code,'/j/'+code+'/','/j/'+code.toUpperCase()]){
   const r=await visit(origin+path);
   assert.equal(r.status,302,path);assert.equal(r.to,origin+'/?event='+x.token);assert.equal(r.text,'');
 }
 // Nothing but the exact eight-character code of the active event is accepted, and nothing is revealed.
 const other=(code[0]==='0'?'1':'0')+code.slice(1);
 for(const path of ['/j/'+other,'/j/'+code.slice(0,7),'/j/'+x.token.slice(0,9),'/j/'+x.token,'/j/','/j/zzzzzzzz','/j/'+code+'/x','/j/%27%20OR%201=1']){
   const r=await visit(origin+path);
   assert.equal(r.status,404,path);assert.equal(r.to,null);assert.match(r.type,/text\/html/);
   assert.match(r.text,/not active/);assert.ok(!r.text.includes(x.token)&&!/Nadia|01700/.test(r.text));
 }
 assert.equal((await visit(origin+'/j/'+code,{method:'POST',body:'{}'})).status,405);
 // Plain http on a deployed site is sent to https first. This computer's rehearsal may use http.
 const plain=await visit('http://casualqr.example.workers.dev/j/'+code);
 assert.equal(plain.status,301);assert.equal(plain.to,origin+'/j/'+code);
 assert.equal((await visit('http://127.0.0.1:8787/j/'+code)).to,'http://127.0.0.1:8787/?event='+x.token);
 // A closed event still opens its form, which then says it is closed. An archived event is gone.
 const closed=await x.edit('toggle',{},await x.read());
 assert.equal((await visit(origin+'/j/'+code)).status,302);
 const next=await x.edit('new',{...info,name:'Next practice'},closed);
 assert.equal((await visit(origin+'/j/'+code)).status,404);
 assert.equal((await visit(next.short)).to,next.url);assert.notEqual(next.short,x.open.short);
});
test('Short link lookups from one network are limited, and the limit answers with a notice',async t=>{
 const x=await begin(t),code=x.token.slice(0,8);
 const visit=()=>worker.fetch(new Request(origin+'/j/'+code,{redirect:'manual'}),{DB:x.DB,STAFF:'unused'});
 for(let i=0;i<600;i++){const r=await visit();if(r.status!==302)assert.fail('lookup '+i+' returned '+r.status)}
 const blocked=await visit();
 assert.equal(blocked.status,429);assert.equal(blocked.headers.get('location'),null);
 assert.match(await blocked.text(),/Wait a few minutes/);
 // The form itself is not affected by the short link limit.
 assert.equal((await x.api('form',{token:x.token})).data.open,true);
});
test('Login attempts are limited even with random IDs',async t=>{
 const {api}=setup(t);
 for(let i=0;i<24;i++)await api('login',{id:'9000',password:'x'},'',401);
 await api('login',{id:'9001',password:'x'},'',429)
});

test('Upload XLSX, check in one of two people with the same name, export and read the updated workbook',async t=>{
  const code=['validation','roster','xlsx-reader','excel'].map(n=>readFileSync('src/'+n+'.js','utf8').replace(/^export .*$/mg,'')).join('\n');
  const ui=runInNewContext(code+'\n;({openRosterWorkbook,rosterPreview,suggestedHeader,guessRosterMap,eventWorkbook})',
    {DOMParser,Blob,DecompressionStream,TextDecoder,TextEncoder});
  const [sheet]=await ui.openRosterWorkbook(readFileSync('sample-registration.xlsx'));
  const matrix=await sheet.read(), header=ui.suggestedHeader(matrix);
  assert.equal(header,2);
  const {list,source,skipped,errors}=ui.rosterPreview(matrix,sheet.name,header,ui.guessRosterMap(matrix[header]),[0,4]);
  assert.equal(list.length,5);assert.equal(skipped,3);assert.equal(errors.length,0);
  const {api,login,edit,report,token,read,check}=await begin(t,list,source);
  await check('Nadia Islam','01700000048',['Chicken sandwich','Water','Brownie']);
  await check('Nadia Islam','+8801700000048',['Veg wrap','Americano','Fruit cup']);
  await check('Nusrat Jahan','01700000003',['Veg wrap','Water','Cookie']);
  await check('Rafi Ahmed','+8801700000005',['Veg wrap','Water','']);
  await check('Tania Noor','01700000011',['','Lemonade','Fruit cup']);
  await check('Guest Example','01700000009',['Chicken sandwich','Iced latte','Brownie']);
  await check('Walk-in Example','01700000012',['Veg wrap','','Brownie']);
  const before=await read();
  const approved=await edit('approve',{id:before.rows.find(r=>r[1]==='Guest Example')[0]},before);
  assert.equal(approved.source.rows[3][1],'CQ-004');
  assert.equal(approved.totals.heldItems[0][0],0);assert.equal(approved.totals.heldItems[0][3],1);
 assert.equal(approved.totals.count,5);assert.equal(approved.totals.hold,1);
  assert.equal(approved.orderNames[0][3].length,2);
  assert.equal((await login(2)).data.source,undefined);
  assert.equal((await login(3)).data.source,undefined);
  assert.equal((await api('form',{token})).data.source,undefined);
  assert.equal((await report((await edit('report',{},approved)).token)).source,undefined);
  const fresh=(await login(1)).data;
  const out=ui.eventWorkbook(fresh);
  const tabs=await ui.openRosterWorkbook(out);
  assert.equal(tabs.map(s=>s.name).join(','),'Overview,Updated roster,Attendance,Orders,Order details');
  const roster=await tabs[1].read(),attendance=await tabs[2].read(),totals=await tabs[3].read(),detail=await tabs[4].read();
  assert.equal(roster[6][1],'CQ-003');assert.equal(roster[6][7],'Waiting');
  assert.equal(roster[7][1],'CQ-004');assert.equal(roster[7][7],'Present');
  assert.equal(roster[7][5],'Orbit');assert.equal(roster[7][10],'Veg wrap');
  assert.equal(roster[4][3],'01700000048');assert.equal(roster[4][10],'Chicken sandwich');
  assert.equal(roster.length,9);assert.equal(attendance.length,11);
  assert.equal(attendance.at(-1)[3],'Unlisted');
  assert.equal(totals.find(r=>r[1]==='Veg wrap')[4],'2');
  assert.equal(totals.find(r=>r[1]==='Veg wrap')[5],'1');
  assert.equal(totals.find(r=>r[1]==='Water')[4],'3');
  assert.equal(detail.filter(r=>r[7]==='Confirmed').length,13);
  assert.equal(detail.filter(r=>r[7]==='On hold').length,2);
  if(process.env.CASUALQR_EXCEL_EXAMPLE)writeFileSync(process.env.CASUALQR_EXCEL_EXAMPLE,out);
});

test('Open form through the Worker: one food question, optional email, denials, retries, privacy and matching exports',async t=>{
  const {api,login,report}=setup(t),admin=await login(0);
  const edit=async(a,p,d,want=200)=>(await api(a,{...p,...rev(d)},admin.cookie,want)).data;
  // A list-based event cannot open without a roster. Only an admin can switch the mode.
  let d=await edit('event',info,admin.data);
  assert.equal(d.walkin,false);
  await edit('toggle',{},d,400);
  await api('event',{...info,walkin:true,...rev(d)},(await login(2)).cookie,403);
  await edit('event',{...info,walkin:'true'},d,400);
  d=await edit('event',{...info,walkin:true},d);
  assert.equal(d.walkin,true);
  await edit('menu',{menu:[['Only one']]},d,400);
  await edit('menu',{menu:[]},d,400);
  d=await edit('menu',{menu:[['Chicken biryani','Beef tehari','Vegetable khichuri']]},d);
  d=await edit('toggle',{},d);
  assert.equal(d.open,true);assert.equal(d.rows.length,0);
  const token=new URL(d.url).searchParams.get('event');
  const form=(await api('form',{token})).data;
  assert.deepEqual(Object.keys(form).sort(),['date','menu','name','open','rev','venue','walkin']);
  assert.equal(form.walkin,true);assert.deepEqual(form.menu,[['Chicken biryani','Beef tehari','Vegetable khichuri']]);
  const send=(name,phone,food,extra={},want=200)=>api('check',{token,rev:form.rev,name,phone,food,...extra},'',want);
  // Denied before anything is saved: bad email, a choice outside the menu, the old three-item shape, no name, bad phone.
  await send('Bad Email','01700000001',['Beef tehari'],{email:'nope'},400);
  await send('Bad Food','01700000001',['Pizza'],{},400);
  await send('Old Shape','01700000001',['Beef tehari','',''],{},400);
  await send('','01700000001',['Beef tehari'],{},400);
  await send('Bad Phone','12345',['Beef tehari'],{},400);
  assert.equal((await api('read',{},admin.cookie)).data.rows.length,0);
  // Bengali digits and a leading zero are kept. The same phone in another format keeps the first order and email.
  assert.deepEqual((await send('Nadia Islam','০১৭০০০০০০৪৮',['Beef tehari'],{email:'nadia@example.com'})).data,{ok:true});
  assert.deepEqual((await send('Nadia Islam','+8801700000048',['Chicken biryani'],{email:'other@example.com'})).data,{ok:true});
  await send('Rafi Ahmed','01700000005',['Beef tehari']);
  await send('Tania Noor','01700000011',['']);
  await send('Guest Example','01700000009',['Vegetable khichuri'],{email:''});
  const now=(await api('read',{},admin.cookie)).data;
  assert.equal(now.rows.length,4);
  assert.ok(now.rows.every(r=>r[3]==='Guest'&&r[4]==='Present'&&!r[10]&&r.length===13&&r[12]===''));
  const nadia=now.rows.find(r=>r[1]==='Nadia Islam');
  assert.deepEqual(nadia.slice(6,12),['01700000048','Beef tehari','','','','nadia@example.com']);
  assert.match(nadia[5],/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
  assert.deepEqual(now.totals.items,[[0,2,1]]);assert.deepEqual(now.totals.heldItems,[[0,0,0]]);
  assert.equal(now.totals.count,3);assert.equal(now.totals.hold,0);
  assert.deepEqual(now.orderNames[0][1].map(p=>p.name),['Nadia Islam','Rafi Ahmed']);
  // Email and full phones stay with admins. Nothing personal is in a public or café answer.
  const door=(await login(2)).data,cafe=(await login(3)).data;
  assert.ok(door.rows.length===4&&door.rows.every(r=>r.length===13&&r[11]===''));
  assert.equal(door.rows.find(r=>r[1]==='Nadia Islam')[6],'•••• 0048');
  assert.equal(cafe.rows,undefined);
  for(const answer of [door,cafe,form])assert.ok(!/example\.com|01700000048/.test(JSON.stringify(answer)));
  assert.ok(!JSON.stringify(form).includes('Nadia'));
  await api('approve',{...rev(now),id:now.rows[0][0]},(await login(2)).cookie,403);
  // The spreadsheet report keeps eleven columns without the email and accepts a one-question menu.
  const exported=await report((await edit('report',{},now)).token);
  assert.ok(exported.rows.length===4&&exported.rows.every(r=>r.length===11));
  assert.ok(!JSON.stringify(exported).includes('example.com'));
  const pages=runInNewContext(readFileSync('reporting/Code.gs','utf8')+'\nreportPages_',{Utilities:{formatDate:()=>'2026-12-17 18:00:00'}});
  const [,,sheetOrders,sheetDetails]=pages(exported,'test');
  assert.equal(JSON.stringify(sheetOrders.rows.slice(1)),JSON.stringify([['Item 1','Chicken biryani',0,0,0,0],['Item 1','Beef tehari',2,0,0,2],['Item 1','Vegetable khichuri',1,0,0,1]]));
  assert.equal(sheetDetails.rows.length,4);
  // The private workbook matches the dashboard, keeps phones as text and adds the email for admins only.
  const code=['validation','roster','xlsx-reader','excel'].map(n=>readFileSync('src/'+n+'.js','utf8').replace(/^export .*$/mg,'')).join('\n');
  const ui=runInNewContext(code+'\n;({openRosterWorkbook,eventWorkbook})',{DOMParser,Blob,DecompressionStream,TextDecoder,TextEncoder});
  const tabs=await ui.openRosterWorkbook(ui.eventWorkbook(now));
  assert.equal(tabs.map(s=>s.name).join(','),'Overview,Attendance,Orders,Order details');
  const [overview,attendance,totals,detail]=await Promise.all(tabs.map(s=>s.read()));
  assert.deepEqual(Array.from(attendance[3]),['ID','Name','Registration phone','List','Attendance','Check-in (Dhaka)','Check-in phone','Item 1','Review','Email','Flag']);
  const line=attendance.find(r=>r[1]==='Nadia Islam');
  assert.deepEqual(Array.from(line.slice(6,10)),['01700000048','Beef tehari','','nadia@example.com']);
  assert.equal(attendance.length,8);
  assert.ok(overview.some(r=>r.includes('Open form responses')));
  now.menu[0].forEach((choice,k)=>{
    const row=totals.find(r=>r[1]===choice);
    assert.equal(row[4],String(now.totals.items[0][k]));assert.equal(row[5],'0');
  });
  assert.equal(totals.length,4+3);
  assert.equal(detail.filter(r=>r[7]==='Confirmed').length,3);assert.equal(detail.filter(r=>r[7]==='On hold').length,0);
  // The mode chosen for the next event is saved. A list-based event again needs its list.
  const closed=await edit('toggle',{},(await api('read',{},admin.cookie)).data);
  await send('Late Person','01700000030',['Beef tehari'],{},400);
  const next=await edit('new',{...info,name:'Next practice',walkin:false},closed);
  assert.equal(next.walkin,false);assert.equal(next.rows.length,0);
  await api('form',{token},'',404);
  await edit('toggle',{},next,400);
});
test('Question names reach the form, dashboard, workbook and nothing else. Bad names are refused',async t=>{
  const {api,login,report}=setup(t),admin=await login(0);
  const edit=async(a,p,d,want=200)=>(await api(a,{...p,...rev(d)},admin.cookie,want)).data;
  let d=await edit('event',{...info,walkin:true},admin.data);
  const menu=[['Americano','Cappuccino','Latte','Iced Cappuccino','Iced Latte'],['Americano','Cappuccino','Latte','Iced Cappuccino']];
  for(const labels of [['Coffee 1'],['Coffee','coffee'],['Coffee 1','=1+1'],['Coffee 1',''],'Coffee'])await edit('menu',{menu,labels},d,400);
  await api('menu',{menu,labels:['Coffee 1','Coffee 2'],...rev(d)},(await login(3)).cookie,403);
  for(const skipFirst of [[true],['yes',false],true])await edit('menu',{menu,labels:['Coffee 1','Coffee 2'],skipFirst},d,400);
  for(const required of [[true],['yes',false],true])await edit('menu',{menu,labels:['Coffee 1','Coffee 2'],required},d,400);
  d=await edit('menu',{menu,labels:['Coffee 1','Coffee 2'],skipFirst:[false,true],required:[true,false]},d);
  assert.deepEqual(d.labels,['Coffee 1','Coffee 2']);assert.deepEqual(d.skipFirst,[false,true]);assert.deepEqual(d.required,[true,false]);
  // The organizer's own short link is saved with the event details and is refused in any other shape.
  await edit('event',{...info,walkin:true,shortUrl:'https://tinyurl.com/a/b'},d,400);
  d=await edit('event',{...info,walkin:true,shortUrl:'tinyurl.com/sample26'},d);
  assert.equal(d.shortUrl,'https://tinyurl.com/sample26');
  d=await edit('toggle',{},d);
  const token=new URL(d.url).searchParams.get('event');
  const form=(await api('form',{token})).data;
  assert.deepEqual(Object.keys(form).sort(),['date','labels','menu','name','open','required','rev','skipFirst','venue','walkin']);
  assert.deepEqual(form.labels,['Coffee 1','Coffee 2']);assert.deepEqual(form.skipFirst,[false,true]);assert.deepEqual(form.required,[true,false]);
  // Door staff with the QR see the short link. The café account does not. Coffee 1 cannot be skipped.
  assert.equal((await login(2)).data.shortUrl,'https://tinyurl.com/sample26');assert.equal((await login(3)).data.shortUrl,undefined);
  const refused=await api('check',{token,rev:form.rev,name:'No First Coffee',phone:'01700000013',food:['','Latte']},'',400);
  assert.match(refused.data.error,/Choose an option for Coffee 1/);
  assert.equal((await api('read',{},admin.cookie)).data.rows.length,0);
  const send=(name,phone,food)=>api('check',{token,rev:form.rev,name,phone,food});
  await send('Nadia Islam','01700000048',['Latte','Americano']);
  await send('Rafi Ahmed','01700000005',['Americano','']);
  await send('Tania Noor','01700000011',['Iced Latte','Latte']);
  await api('check',{token,rev:form.rev,name:'Wrong Group','phone':'01700000012',food:['Latte','Iced Latte']},'',400);
  const now=(await api('read',{},admin.cookie)).data;
  assert.deepEqual(now.totals.items,[[1,0,1,0,1],[1,0,1,0]]);assert.equal(now.totals.count,3);
  assert.deepEqual((await login(3)).data.labels,['Coffee 1','Coffee 2']);
  // The Sheets report keeps eleven columns per person and carries the question names for its headings.
  const exported=await report((await edit('report',{},now)).token);
  assert.deepEqual(exported.labels,['Coffee 1','Coffee 2']);assert.ok(exported.rows.every(r=>r.length===11));
  assert.equal(exported.skipFirst,undefined);assert.equal(exported.required,undefined);assert.equal(exported.shortUrl,undefined);
  const pages=runInNewContext(readFileSync('reporting/Code.gs','utf8')+'\nreportPages_',{Utilities:{formatDate:()=>'2026-12-17 18:00:00'}});
  const sheet=pages(exported,'test');
  assert.equal(sheet[2].rows.length,10);
  assert.equal(JSON.stringify(sheet[2].rows[3]),JSON.stringify(['Coffee 1','Latte',1,0,0,1]));
  assert.equal(JSON.stringify(sheet[1].rows[0].slice(7,10)),JSON.stringify(['Coffee 1','Coffee 2','Item 3']));
  // Workbook columns and order rows carry the names, and its quantities match the dashboard.
  const code=['validation','roster','xlsx-reader','excel'].map(n=>readFileSync('src/'+n+'.js','utf8').replace(/^export .*$/mg,'')).join('\n');
  const ui=runInNewContext(code+'\n;({openRosterWorkbook,eventWorkbook})',{DOMParser,Blob,DecompressionStream,TextDecoder,TextEncoder});
  const tabs=await ui.openRosterWorkbook(ui.eventWorkbook(now));
  const [overview,attendance,totals,detail]=await Promise.all(tabs.map(s=>s.read()));
  assert.deepEqual(Array.from(attendance[3]).slice(7),['Coffee 1','Coffee 2','Review','Email','Flag']);
  assert.deepEqual(Array.from(attendance.find(r=>r[1]==='Nadia Islam').slice(7,9)),['Latte','Americano']);
  assert.ok(overview.some(r=>r[0]==='Coffee 2'));
  menu.forEach((group,i)=>group.forEach((choice,k)=>{
    const row=totals.find(r=>r[0]==='Coffee '+(i+1)&&r[1]===choice);
    assert.equal(row[4],String(now.totals.items[i][k]),'Coffee '+(i+1)+' '+choice);
  }));
  assert.equal(totals.length,4+9);
  assert.equal(detail.filter(r=>r[0]==='Coffee 2'&&r[7]==='Confirmed').length,2);
  assert.ok(!detail.some(r=>/^Item \d$/.test(r[0])));
});
test('Staff change the quantity to order with minus and plus. Responses, permissions and exports stay correct',async t=>{
  const {api,login,report,DB}=setup(t),admin=await login(0);
  const edit=async(a,p,d,want=200)=>(await api(a,{...p,...rev(d)},admin.cookie,want)).data;
  let d=await edit('event',{...info,walkin:true},admin.data);
  d=await edit('menu',{menu:[['Americano','Latte'],['Americano','Cappuccino']],labels:['Coffee 1','Coffee 2']},d);
  d=await edit('toggle',{},d);
  const token=new URL(d.url).searchParams.get('event'),form=(await api('form',{token})).data;
  assert.equal(form.adjust,undefined);
  const send=(name,phone,food)=>api('check',{token,rev:form.rev,name,phone,food});
  await send('Nadia Islam','01700000048',['Latte','Americano']);
  await send('Rafi Ahmed','01700000005',['Latte','']);
  const door=await login(2),cafe=await login(3);
  const tap=(who,item,choice,by,want=200,extra={})=>api('adjust',{eventId:d.eventId,item,choice,by,...extra},who.cookie,want);
  assert.deepEqual(door.data.adjust,[[0,0],[0,0]]);assert.equal(door.data.rights.adjust,true);assert.equal(cafe.data.rights.adjust,false);
  // Admin and the door co-admin add spare cups. The café account and signed-out visitors cannot.
  assert.deepEqual((await tap(admin,0,1,1)).data.adjust,[[0,1],[0,0]]);
  assert.deepEqual((await tap(door,0,1,1)).data.adjust,[[0,2],[0,0]]);
  assert.match((await tap(cafe,0,1,1,403)).data.error,/cannot change order quantities/);
  await api('adjust',{eventId:d.eventId,item:0,choice:1,by:1},'',401);
  // Refused shapes, another event, and going below zero. An option nobody chose stays at zero.
  for(const [item,choice,by] of [[0,1,2],[0,1,0],[0,5,1],[3,0,1],['0',1,1],[0,1,'1']])await tap(admin,item,choice,by,400);
  await tap(admin,0,1,1,409,{eventId:'another-event'});
  await tap(admin,0,0,-1,400);
  for(let i=0;i<4;i++)await tap(door,0,1,-1);
  assert.match((await tap(door,0,1,-1,400)).data.error,/already zero/);
  let now=(await api('read',{},admin.cookie)).data;
  assert.deepEqual(now.adjust,[[0,-2],[0,0]]);
  // The saved responses and counted totals never move, and attendee forms opened earlier still submit.
  assert.deepEqual(now.totals.items,[[0,2],[1,0]]);assert.equal(now.rows.length,2);assert.equal(now.rev,form.rev);
  await send('Tania Noor','01700000011',['Americano','Cappuccino']);
  // Twelve taps sent together are all counted.
  await Promise.all(Array.from({length:12},(_,i)=>tap(i%2?door:admin,1,1,1)));
  for(let i=0;i<5;i++)await tap(admin,0,1,1);
  now=(await api('read',{},admin.cookie)).data;
  assert.deepEqual(now.adjust,[[0,3],[0,12]]);assert.deepEqual(now.totals.items,[[1,2],[1,1]]);
  assert.deepEqual((await api('read',{},cafe.cookie)).data.adjust,[[0,3],[0,12]]);
  // The Sheets report carries the changes, and the connector shows the same final quantity as Orders.
  const exported=await report((await edit('report',{},now)).token);
  assert.deepEqual(exported.adjust,[[0,3],[0,12]]);assert.deepEqual(exported.totals.items,[[1,2],[1,1]]);
  const sheetPages=runInNewContext(readFileSync('reporting/Code.gs','utf8')+'\nreportPages_',{Utilities:{formatDate:()=>'2026-12-17 18:00:00'}});
  assert.equal(JSON.stringify(sheetPages(exported,'test')[2].rows.slice(1)),JSON.stringify([['Coffee 1','Americano',1,0,0,1],['Coffee 1','Latte',2,0,3,5],
    ['Coffee 2','Americano',1,0,0,1],['Coffee 2','Cappuccino',1,0,12,13]]));
  const code=['validation','roster','xlsx-reader','excel'].map(n=>readFileSync('src/'+n+'.js','utf8').replace(/^export .*$/mg,'')).join('\n');
  const ui=runInNewContext(code+'\n;({openRosterWorkbook,eventWorkbook})',{DOMParser,Blob,DecompressionStream,TextDecoder,TextEncoder});
  const tabs=await ui.openRosterWorkbook(ui.eventWorkbook((await api('read',{},admin.cookie)).data));
  const totals=await tabs.find(s=>s.name==='Orders').read();
  assert.deepEqual(Array.from(totals[3]),['Group','Choice','Participants','Guests','Confirmed','On hold','Changed by staff','Final to order']);
  const line=(group,choice)=>Array.from(totals.find(r=>r[0]===group&&r[1]===choice)).slice(4);
  assert.deepEqual(line('Coffee 1','Latte'),['2','0','3','5']);assert.deepEqual(line('Coffee 1','Americano'),['1','0','0','1']);
  assert.deepEqual(line('Coffee 2','Cappuccino'),['1','0','12','13']);assert.deepEqual(line('Coffee 2','Americano'),['1','0','0','1']);
  // Who changed it last is recorded. A co-admin without the permission loses the buttons on the server too.
  const saved=DB.prepare('SELECT delta,changed_by FROM adjustments WHERE event_id=? AND item=0 AND choice=1').bind(now.eventId).first();
  assert.equal(saved.delta,3);assert.equal(saved.changed_by,'1001');
  now=await edit('access',{access:[{attendance:true,orders:true,details:true,adjust:false},{orders:true,adjust:true}]},now);
  const doorAgain=await login(2),cafeAgain=await login(3);
  await api('adjust',{eventId:now.eventId,item:0,choice:1,by:1},doorAgain.cookie,403);
  assert.deepEqual((await api('adjust',{eventId:now.eventId,item:0,choice:1,by:1},cafeAgain.cookie)).data.adjust,[[0,4],[0,12]]);
  // A new event starts without changes, and the old event's changes cannot be touched from it.
  const closed=await edit('toggle',{},(await api('read',{},admin.cookie)).data);
  const next=await edit('new',{...info,name:'Next practice',walkin:true},closed);
  assert.deepEqual(next.adjust,[[0,0,0,0],[0,0,0,0],[0,0,0,0]]);
  await api('adjust',{eventId:now.eventId,item:0,choice:1,by:1},admin.cookie,409);
  // Saving a new menu before any response clears changes made against the old options.
  await api('adjust',{eventId:next.eventId,item:0,choice:0,by:1},admin.cookie);
  const menu=await edit('menu',{menu:[['Tea','Coffee']]},(await api('read',{},admin.cookie)).data);
  assert.deepEqual(menu.adjust,[[0,0]]);
  assert.equal(DB.prepare('SELECT COUNT(*) AS n FROM adjustments WHERE event_id=?').bind(next.eventId).first().n,0);
});
test('Admins remove selected responses and staff flag people. Totals, exports and the removed copy stay right',async t=>{
  const {api,login,report,DB}=setup(t),admin=await login(0);
  const edit=async(a,p,d,want=200)=>(await api(a,{...p,...rev(d)},admin.cookie,want)).data;
  let d=await edit('event',{...info,walkin:true},admin.data);
  d=await edit('import',{list:[{name:'Listed Person',phone:'01700000060'},{name:'Waiting Person'}]},d);
  d=await edit('menu',{menu:[['Americano','Latte'],['Americano','Cappuccino']],labels:['Coffee 1','Coffee 2']},d);
  d=await edit('toggle',{},d);
  const token=new URL(d.url).searchParams.get('event'),form=(await api('form',{token})).data;
  const send=(name,phone,food,email='')=>api('check',{token,rev:form.rev,name,phone,food,email});
  await send('Listed Person','01700000060',['Latte','']);
  await send('Nadia Islam','01700000048',['Latte','Americano'],'nadia@example.com');
  await send('Rafi Ahmed','01700000005',['Latte','']);
  await send('Tania Noor','01700000011',['Americano','Cappuccino']);
  const door=await login(2),cafe=await login(3);
  let now=(await api('read',{},admin.cookie)).data;
  const id=name=>now.rows.find(r=>r[1]===name)[0];
  const act=(who,action,body,want=200)=>api(action,{eventId:now.eventId,...body},who.cookie,want);
  // Flag: the door co-admin and admins can, the café account and signed-out visitors cannot.
  assert.equal((await act(door,'mark',{id:id('Rafi Ahmed'),on:true})).data.rows.find(r=>r[1]==='Rafi Ahmed')[12],'1');
  await act(cafe,'mark',{id:id('Rafi Ahmed'),on:false},403);
  await api('mark',{eventId:now.eventId,id:id('Rafi Ahmed'),on:false},'',401);
  for(const body of [{id:'99',on:true},{id:id('Rafi Ahmed'),on:'yes'},{id:7,on:true}])await act(admin,'mark',body,400);
  await api('mark',{eventId:'another-event',id:id('Rafi Ahmed'),on:true},admin.cookie,409);
  await act(admin,'mark',{id:id('Nadia Islam'),on:true});
  await act(admin,'mark',{id:id('Rafi Ahmed'),on:false});
  now=(await api('read',{},admin.cookie)).data;
  assert.deepEqual(now.rows.filter(r=>r[12]==='1').map(r=>r[1]),['Nadia Islam']);
  // Two spare lattes were added, then one taken off Americano, before anyone is removed.
  await act(admin,'adjust',{item:0,choice:0,by:-1});
  for(let i=0;i<2;i++)await act(admin,'adjust',{item:0,choice:1,by:1});
  // Remove: co-admins and signed-out visitors are refused, and so are bad selections.
  await act(door,'remove',{ids:[id('Rafi Ahmed')]},403);
  await act(cafe,'remove',{ids:[id('Rafi Ahmed')]},403);
  await api('remove',{eventId:now.eventId,ids:[id('Rafi Ahmed')]},'',401);
  for(const ids of [[],['99'],[id('Rafi Ahmed'),id('Rafi Ahmed')],[id('Waiting Person')],'all',[5]])await act(admin,'remove',{ids},400);
  await api('remove',{eventId:'another-event',ids:[id('Rafi Ahmed')]},admin.cookie,409);
  assert.equal((await api('read',{},admin.cookie)).data.rows.length,5);
  // A guest, the only Americano drinker and the checked-in person from the list are removed together.
  const after=(await act(admin,'remove',{ids:[id('Nadia Islam'),id('Tania Noor'),id('Listed Person')]})).data;
  assert.deepEqual(after.rows.map(r=>r[1]).sort(),['Listed Person','Rafi Ahmed','Waiting Person']);
  assert.deepEqual(after.rows.find(r=>r[1]==='Listed Person').slice(3),['Participant','','','','','','','','','']);
  assert.deepEqual(after.totals.items,[[0,1],[0,0]]);assert.equal(after.totals.count,1);
  assert.equal(after.rev,form.rev);
  // The minus on Americano can no longer exceed its count. The spare lattes stay.
  assert.deepEqual(after.adjust,[[0,2],[0,0]]);
  assert.equal(DB.prepare('SELECT delta FROM adjustments WHERE event_id=? AND item=0 AND choice=0').bind(now.eventId).first().delta,0);
  // Each removed answer is kept in a separate table with who removed it. It is in no view or report.
  const copies=DB.prepare('SELECT COUNT(*) AS n,MIN(removed_by) AS who FROM removed WHERE event_id=?').bind(now.eventId).first();
  assert.equal(copies.n,3);assert.equal(copies.who,'1001');
  const nadia=DB.prepare("SELECT phone,item1,email,kind FROM removed WHERE event_id=? AND name='Nadia Islam'").bind(now.eventId).first();
  assert.deepEqual({...nadia},{phone:'01700000048',item1:'Latte',email:'nadia@example.com',kind:'Guest'});
  for(const who of [admin,door,cafe])assert.ok(!JSON.stringify((await api('read',{},who.cookie)).data).includes('Nadia'));
  const exported=await report((await edit('report',{},after)).token);
  assert.ok(!JSON.stringify(exported).includes('Nadia'));assert.deepEqual(exported.totals.items,[[0,1],[0,0]]);
  const pages=runInNewContext(readFileSync('reporting/Code.gs','utf8')+'\nreportPages_',{Utilities:{formatDate:()=>'2026-12-17 18:00:00'}});
  assert.equal(JSON.stringify(pages(exported,'test')[2].rows[2]),JSON.stringify(['Coffee 1','Latte',1,0,2,3]));
  // The removed phones can answer again, the same person from the list included.
  await send('Nadia Islam','01700000048',['Americano','']);
  await send('Listed Person','01700000060',['Americano','Americano']);
  now=(await api('read',{},admin.cookie)).data;
  assert.equal(now.rows.length,4);assert.equal(new Set(now.rows.map(r=>r[0])).size,4);
  assert.deepEqual(now.rows.find(r=>r[1]==='Listed Person').slice(3,5),['Participant','Present']);
  assert.deepEqual(now.totals.items,[[2,1],[1,0]]);
  // The private workbook lists who is flagged.
  await act(admin,'mark',{id:id('Rafi Ahmed'),on:true});
  const code=['validation','roster','xlsx-reader','excel'].map(n=>readFileSync('src/'+n+'.js','utf8').replace(/^export .*$/mg,'')).join('\n');
  const ui=runInNewContext(code+'\n;({openRosterWorkbook,eventWorkbook})',{DOMParser,Blob,DecompressionStream,TextDecoder,TextEncoder});
  const tabs=await ui.openRosterWorkbook(ui.eventWorkbook((await api('read',{},admin.cookie)).data));
  const sheet=await tabs.find(s=>s.name==='Attendance').read();
  assert.equal(sheet[3].at(-1),'Flag');
  assert.equal(sheet.find(r=>r[1]==='Rafi Ahmed').at(-1),'Flagged');assert.equal(sheet.find(r=>r[1]==='Nadia Islam').at(-1),'');
  // Removing everyone who answered unlocks the menu again, as before the first answer.
  const closed=await edit('toggle',{},(await api('read',{},admin.cookie)).data);
  await edit('menu',{menu:[['Tea','Coffee']]},closed,400);
  await act(admin,'remove',{ids:now.rows.filter(r=>r[4]).map(r=>r[0])});
  const cleared=(await api('read',{},admin.cookie)).data;
  assert.ok(cleared.rows.every(r=>!r[4]));
  assert.deepEqual((await edit('menu',{menu:[['Tea','Coffee']]},cleared)).menu,[['Tea','Coffee']]);
});
test('Two people racing for one approved seat: held on a list event, both counted on an open form',async t=>{
  for(const walkin of [false,true]){
    const {api,login}=setup(t),admin=await login(0);
    const edit=async(a,p,d)=>(await api(a,{...p,...rev(d)},admin.cookie)).data;
    let d=await edit('event',{...info,walkin},admin.data);
    d=await edit('import',{list:[{name:'Solo Name'},{name:'Nadia Islam',phone:'01700000048'}]},d);
    d=await edit('toggle',{},d);
    const token=new URL(d.url).searchParams.get('event'),food=d.menu.map(g=>g[0]);
    const send=(name,phone)=>api('check',{token,rev:d.rev,name,phone,food});
    await Promise.all([send('Solo Name','01700000021'),send('Solo Name','01700000022'),send('Nadia Islam','01700000048'),send('Unknown Person','01700000023')]);
    const now=(await api('read',{},admin.cookie)).data,solo=now.rows.filter(r=>r[1]==='Solo Name');
    assert.equal(now.rows.length,4);
    assert.equal(now.rows.find(r=>r[1]==='Nadia Islam')[3],'Participant');
    assert.equal(solo.filter(r=>r[3]==='Participant'&&r[4]==='Present').length,1);
    const other=solo.find(r=>r[3]!=='Participant'),unknown=now.rows.find(r=>r[1]==='Unknown Person');
    if(walkin){
      assert.deepEqual([other[3],other[4],other[10]],['Guest','Present','']);
      assert.deepEqual([unknown[3],unknown[4],unknown[10]],['Guest','Present','']);
      assert.equal(now.totals.count,4);assert.equal(now.totals.hold,0);assert.equal(now.totals.items[0][0],4);
    }else{
      assert.deepEqual([other[3],other[4]],['Unlisted','Review']);
      assert.match(other[10],/Seat already claimed|Already present/);
      assert.deepEqual([unknown[3],unknown[4],unknown[10]],['Unlisted','Review','Name not found']);
      assert.equal(now.totals.count,2);assert.equal(now.totals.hold,2);
      assert.equal(now.totals.items[0][0],2);assert.equal(now.totals.heldItems[0][0],2);
    }
  }
});
test('120 open-form submissions sent together, each phone twice, save 60 people with separate IDs',async t=>{
  const {api,login}=setup(t),admin=await login(0);
  const edit=async(a,p,d)=>(await api(a,{...p,...rev(d)},admin.cookie)).data;
  let d=await edit('event',{...info,walkin:true},admin.data);
  d=await edit('menu',{menu:[['Tea','Coffee'],['Cake','Fruit','Biscuit']]},d);
  d=await edit('toggle',{},d);
  const token=new URL(d.url).searchParams.get('event');
  const people=Array.from({length:60},(_,i)=>({name:'Example '+i,phone:'017000001'+String(i).padStart(2,'0'),food:[i%2?'Tea':'Coffee',i%3?'':'Cake']}));
  await Promise.all([...people,...people].map(p=>api('check',{token,rev:d.rev,...p})));
  const now=(await api('read',{},admin.cookie)).data;
  assert.equal(now.rows.length,60);assert.equal(new Set(now.rows.map(r=>r[0])).size,60);
  assert.equal(new Set(now.rows.map(r=>r[6])).size,60);
  assert.deepEqual(now.totals.items,[[30,30],[20,0,0]]);assert.equal(now.totals.count,60);assert.equal(now.totals.hold,0);
});
