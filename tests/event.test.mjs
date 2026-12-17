import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inflateSync} from 'node:zlib';
import {localDatabase} from '../tools/db.mjs';
import {planEvent,eventStatements,applyLocal,currentLocal,siteOrigin,shortLink,qrGrid,qrPng,qrSvg,poster,writeEventFiles,describe} from '../tools/event.mjs';
import {VERSION} from '../src/version.js';
import worker from '../src/worker.js';

const origin='https://casualqr.example.workers.dev';
const ids=['1001','1002','2001','2002'];
const spec=()=>({name:"Sample meetup; it's open",date:'2027-01-08',venue:'Practice hall',
  menu:[['Chicken biryani','Beef tehari','Vegetable khichuri'],['Cola','Water']]});
function setup(t){
  const DB=localDatabase();t.after(()=>DB.close());
  const passwords=ids.map(()=>randomBytes(24).toString('base64url'));
  const STAFF=ids.map((id,i)=>createHash('sha256').update('CasualQR:'+id+':'+passwords[i]).digest('hex')).join(':');
  async function api(action,body={},cookie='',want=200){
    const request=new Request(origin+'/api/'+action,{method:'POST',body:JSON.stringify(body),
      headers:{origin,cookie,'X-CasualQR':'1','X-CasualQR-Version':VERSION,'content-type':'application/json'}});
    const response=await worker.fetch(request,{DB,STAFF});
    const data=await response.json();
    assert.equal(response.status,want,action+': '+(data.error||'unexpected status'));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const login=i=>api('login',{id:ids[i],password:passwords[i]});
  return {DB,api,login};
}

test('Event file follows the dashboard rules and rejects unknown fields before any change',()=>{
  const plan=planEvent(spec());
  assert.equal(plan.config.open,true);assert.equal(plan.config.walkin,true);
  assert.deepEqual(plan.config.menu[1],['Cola','Water']);
  assert.match(plan.token,/^[0-9a-f]{48}$/);assert.notEqual(planEvent(spec()).token,plan.token);
  assert.match(describe(plan.config),/Friday, 8 January 2027[\s\S]*Open form[\s\S]*Item 2   Cola \| Water/);
  const named=planEvent({...spec(),labels:['Main dish','Drink']});
  assert.deepEqual(named.config.labels,['Main dish','Drink']);
  assert.match(describe(named.config),/Main dish\s+Chicken biryani \| Beef tehari \| Vegetable khichuri \| Skip\nDrink\s+Cola \| Water \| Skip$/);
  assert.equal(plan.config.labels,undefined);assert.equal(plan.config.skipFirst,undefined);
  // Skip can be shown first for chosen questions. The summary lists the choices in form order.
  const first=planEvent({...spec(),labels:['Main dish','Drink'],skipFirst:[false,true]});
  assert.deepEqual(first.config.skipFirst,[false,true]);
  assert.match(describe(first.config),/khichuri \| Skip\nDrink\s+Skip \| Cola \| Water$/);
  assert.equal(planEvent({...spec(),skipFirst:[false,false]}).config.skipFirst,undefined);
  // A must-choose question and the organizer's own short link.
  const must=planEvent({...spec(),labels:['Main dish','Drink'],required:[true,false],skipFirst:[false,true],shortUrl:'tinyurl.com/sample26'});
  assert.deepEqual(must.config.required,[true,false]);assert.equal(must.config.shortUrl,'https://tinyurl.com/sample26');
  assert.match(describe(must.config),/Short    https:\/\/tinyurl\.com\/sample26[^\n]*\nMain dish\s+Chicken biryani \| Beef tehari \| Vegetable khichuri \| \(must choose, no Skip\)\nDrink\s+Skip \| Cola \| Water$/);
  for(const bad of [{required:[true]},{required:'yes'},{shortUrl:'https://tinyurl.com/a/b'},{shortUrl:'javascript:alert(1)'}])assert.throws(()=>planEvent({...spec(),...bad}));
  for(const skipFirst of [[true],[true,false,true],['yes',false],true,[1,0]])assert.throws(()=>planEvent({...spec(),skipFirst}));
  for(const labels of [['Only one'],['Same','same'],['Main dish',''],'Main dish'])assert.throws(()=>planEvent({...spec(),labels}));
  const listed=planEvent({...spec(),walkin:false});
  assert.equal(listed.config.open,false);assert.match(describe(listed.config),/Created closed/);
  for(const bad of [null,[],{...spec(),price:5},{...spec(),walkin:'yes'},{...spec(),name:'=SUM(A1)'},{...spec(),date:'08/01/2027'},
    {...spec(),date:'2027-02-30'},{...spec(),venue:''},{...spec(),menu:[]},{...spec(),menu:[['Only one']]},
    {...spec(),menu:[['Tea','tea']]},{...spec(),menu:[Array.from({length:9},(_,i)=>'Option '+i)]},
    {...spec(),menu:[['A','B'],['C','D'],['E','F'],['G','H']]}])assert.throws(()=>planEvent(bad));
});

test('Creator opens the first event, refuses while check-in is open and carries staff permissions over',async t=>{
  const {DB,api,login}=setup(t);
  const first=planEvent(spec());
  assert.deepEqual(applyLocal(DB,first),{created:true,blocked:false});
  const form=(await api('form',{token:first.token})).data;
  assert.deepEqual(form,{name:"Sample meetup; it's open",date:'2027-01-08',venue:'Practice hall',open:true,
    menu:first.config.menu,rev:first.config.rev,walkin:true});

  // A person without any approved list is counted at once. A retry keeps the first order.
  const answer=food=>({token:first.token,rev:form.rev,name:'Fictional Guest',phone:'০১৭০০০০০০৪৮',email:'guest@example.com',food});
  await api('check',answer(['Beef tehari','Water']));
  await api('check',{...answer(['Chicken biryani','Cola']),phone:'+8801700000048'});
  const admin=await login(0);
  assert.equal(admin.data.eventId,first.id);assert.equal(admin.data.rows.length,1);
  assert.deepEqual(admin.data.rows[0].slice(3,12),['Guest','Present',admin.data.rows[0][5],'01700000048','Beef tehari','Water','','','guest@example.com']);
  assert.deepEqual(admin.data.totals.items,[[0,1,0],[0,1]]);assert.equal(admin.data.totals.hold,0);

  // An open check-in blocks the creator. The running event and its link stay as they were.
  const second=planEvent({...spec(),name:'Second sample'});
  assert.deepEqual(applyLocal(DB,second),{created:false,blocked:true});
  assert.equal((await api('form',{token:first.token})).data.open,true);
  await api('form',{token:second.token},'',404);
  assert.equal((await api('read',{},admin.cookie)).data.rows.length,1);

  // After an admin limits a co-admin and closes check-in, the next event keeps that setting.
  const view=(await api('access',{eventId:first.id,rev:admin.data.rev,access:[{attendance:true},{orders:true}]},admin.cookie)).data;
  const closed=(await api('toggle',{eventId:first.id,rev:view.rev},admin.cookie)).data;
  assert.equal(closed.open,false);
  assert.deepEqual(applyLocal(DB,second),{created:true,blocked:false});
  const next=(await api('read',{},admin.cookie)).data;
  assert.equal(next.eventId,second.id);assert.equal(next.name,'Second sample');assert.equal(next.rows.length,0);
  assert.deepEqual(next.access,[{attendance:true,orders:false,details:false,adjust:false},{attendance:false,orders:true,details:false,adjust:false}]);
  assert.equal(next.url,origin+'/?event='+second.token);
  await api('form',{token:first.token},'',404);
  // The archived answers stay in the database and never appear in the new event.
  assert.equal(DB.prepare('SELECT COUNT(*) AS n FROM attendees WHERE event_id=?').bind(first.id).first().n,1);
  assert.equal(DB.prepare('SELECT COUNT(*) AS n FROM events WHERE active=1').first().n,1);
});

test('Statements keep quotes and semicolons inside literals and never run for a malformed plan',()=>{
  const plan=planEvent(spec());
  const sql=eventStatements(plan);
  assert.equal(sql.length,3);
  assert.ok(sql[1].includes("it''s open")&&!sql[1].includes("it's open"));
  assert.throws(()=>eventStatements({...plan,token:"x' OR 1=1 --"}));
  assert.throws(()=>eventStatements({...plan,id:"'; DROP TABLE events; --"}));
});

test('Links and QR files use only the owner site and the bundled encoder',t=>{
  assert.equal(siteOrigin(origin+'/','remote','casualqr'),origin);
  assert.equal(siteOrigin('http://127.0.0.1:8787','local'),'http://127.0.0.1:8787');
  for(const bad of ['https://example.com','http://casualqr.example.workers.dev',origin+'/?event=abc',
    'https://other.example.workers.dev','https://casualqr.your-subdomain.workers.dev','',undefined])
    assert.throws(()=>siteOrigin(bad,'remote','casualqr'));
  for(const bad of [origin,'http://192.168.0.5:8787','http://127.0.0.1','http://127.0.0.1:8787/x'])
    assert.throws(()=>siteOrigin(bad,'local'));

  const plan=planEvent({...spec(),name:'<b>Sample</b> & friends'}),link=origin+'/?event='+plan.token;
  const grid=qrGrid(link),png=qrPng(link,6),side=(grid.length+8)*6;
  assert.ok(grid.length>=21&&grid.every(row=>row.length===grid.length));
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16),side);assert.equal(png.readUInt32BE(20),side);
  // Decode the image and compare every module with the encoder, plus the quiet zone.
  const length=png.readUInt32BE(33);
  assert.equal(png.toString('latin1',37,41),'IDAT');
  const pixels=inflateSync(png.subarray(41,41+length));
  assert.equal(pixels.length,(side+1)*side);
  const at=(x,y)=>pixels[(y*6+3)*(side+1)+1+x*6+3];
  for(let y=0;y<grid.length+8;y++)for(let x=0;x<grid.length+8;x++){
    const dark=grid[y-4]?.[x-4]==='1';
    assert.equal(at(x,y),dark?0:255);
  }
  // The squares carry their own colour, so a page style for line icons cannot hide the code.
  assert.ok(qrSvg(link).startsWith('<svg')&&qrSvg(link).includes('<path fill="#000" stroke="none" d="M'));

  // The short link is the site's own /j/ path with the first eight token characters.
  const short=shortLink(origin,plan.token);
  assert.equal(short,origin+'/j/'+plan.token.slice(0,8));
  const page=poster(plan.config,link,short);
  assert.ok(page.includes('&lt;b&gt;Sample&lt;/b&gt; &amp; friends')&&!page.includes('<b>Sample'));
  assert.ok(page.includes('>casualqr.example.workers.dev/j/'+plan.token.slice(0,8)+'</div>')&&!/<script|<link|<img|src=|@import|url\(/i.test(page));
  // The printed text never shows the long token. No address of another site appears anywhere.
  assert.ok(!page.includes(plan.token));
  assert.deepEqual([...new Set(page.match(/https?:\/\/[^\s"'<]+/g))],['http://www.w3.org/2000/svg']);

  const dir=mkdtempSync(join(tmpdir(),'casualqr-event-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  const out=writeEventFiles(plan,origin,dir);
  assert.equal(out.link,link);assert.equal(out.short,short);
  assert.deepEqual(readdirSync(out.dir).sort(),['attendee-link.txt','poster.html','qr.png','qr.svg']);
  const text=readFileSync(join(out.dir,'attendee-link.txt'),'utf8');
  assert.ok(text.includes('\n'+short+'\n')&&text.includes('\n'+link+'\n')&&text.indexOf(short)<text.indexOf(link));
  assert.throws(()=>writeEventFiles(plan,origin,dir));
  // Making the files again for the same event uses a separate folder and leaves the first one alone.
  const again=writeEventFiles(plan,origin,dir,'-links-031500');
  assert.notEqual(again.dir,out.dir);assert.equal(readdirSync(again.dir).length,4);
  // With the organizer's own short link, the poster prints that one. The QR still holds the full link.
  const own=planEvent({...spec(),shortUrl:'tinyurl.com/sample26'});
  const made=writeEventFiles(own,origin,dir);
  assert.equal(made.custom,'https://tinyurl.com/sample26');
  const printed=readFileSync(join(made.dir,'poster.html'),'utf8');
  assert.ok(printed.includes('>tinyurl.com/sample26</div>')&&!printed.includes('/j/')&&!printed.includes(own.token));
  assert.equal(readFileSync(join(made.dir,'qr.svg'),'utf8'),qrSvg(origin+'/?event='+own.token));
  const listed=readFileSync(join(made.dir,'attendee-link.txt'),'utf8');
  assert.ok(listed.indexOf('https://tinyurl.com/sample26')<listed.indexOf(origin+'/j/')&&listed.includes(origin+'/?event='+own.token));
});

test('The live event can be read back to make its link files again, without changing it',async t=>{
  const {DB,api}=setup(t);
  assert.throws(()=>currentLocal(DB),/no current event/);
  const plan=planEvent({...spec(),labels:['Main dish','Drink']});
  applyLocal(DB,plan);
  const before=DB.prepare('SELECT config FROM events WHERE active=1').first().config;
  const live=currentLocal(DB);
  assert.equal(live.id,plan.id);assert.equal(live.token,plan.token);
  assert.deepEqual(live.config.labels,['Main dish','Drink']);assert.equal(live.config.open,true);
  assert.equal(DB.prepare('SELECT config FROM events WHERE active=1').first().config,before);
  // Files made from the read-back event lead to the same working form.
  assert.equal(shortLink(origin,live.token),origin+'/j/'+plan.token.slice(0,8));
  assert.equal((await api('form',{token:live.token})).data.name,"Sample meetup; it's open");
});
