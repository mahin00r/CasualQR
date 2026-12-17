import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {request} from 'node:http';
import {runInNewContext} from 'node:vm';
import {quickOrigin,practiceEvent} from '../tools/mobile.mjs';
import {launchCard} from '../tools/launch-card.mjs';
import {createAppServer} from '../tools/serve.mjs';
import {VERSION} from '../src/version.js';

const origin='https://fictional-unit-test.trycloudflare.com';
const host=new URL(origin).host;
test('Recognize only a complete HTTPS Quick Tunnel address',()=>{
  assert.equal(quickOrigin('2026-12-17 INF |  '+origin+'  |'),origin);
  assert.equal(quickOrigin(origin+'/'),origin);
  for(const x of [origin+'.invalid',origin+'/private',origin+'?test',origin+'@other.net',
    origin.replace('https:','http:'),'https://api.trycloudflare.com/tunnel',
    'https://nested.sub.trycloudflare.com','https://example.workers.dev']){
    assert.equal(quickOrigin(x),null);
  }
});

test('Every practice launch uses separate accounts and an open fictional five-person event',t=>{
  const a=practiceEvent(),b=practiceEvent();
  t.after(()=>{a.env.DB.close();b.env.DB.close()});
  assert.notEqual(a.qr,b.qr);
  assert.ok(a.env.STAFF!==b.env.STAFF);
  const row=a.env.DB.prepare('SELECT config FROM events WHERE active=1').first();
  const cfg=JSON.parse(row.config);
  assert.equal(cfg.source.rows.length,5);assert.equal(cfg.open,true);
  assert.equal(cfg.source.rows[0][2],'Nadia Islam');
  const html=launchCard(origin,a.qr);
  assert.equal(html.split('<svg').length-1,2);
  assert.ok(html.includes(origin+'/?event='+a.qr)&&html.includes('href="'+origin+'/"'));
  assert.ok(a.passwords.every(v=>!html.includes(v)));
  assert.ok(!html.includes(a.env.STAFF));
});

async function setup(t){
  const event=practiceEvent();
  let pinned=null;
  const server=createAppServer(event.env,()=>pinned,{temporary:true});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const port=server.address().port;
  t.after(()=>{server.close();server.closeAllConnections();event.env.DB.close()});
  function send(path,body=null,extra={}){
    return new Promise((resolve,reject)=>{
      const headers={Host:host,Origin:origin,'Content-Type':'application/json',
        'X-CasualQR':'1','X-CasualQR-Version':VERSION,...extra};
      const req=request({host:'127.0.0.1',port,method:body?'POST':'GET',path,headers},res=>{
        let raw='';
        res.setEncoding('utf8');res.on('data',x=>raw+=x);
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,raw}));
      });
      req.once('error',reject);req.end(body?JSON.stringify(body):undefined);
    });
  }
  return {event,port,send,ready(){pinned=origin}};
}

test('Preview requires the pinned origin and never publishes a project directory or report',async t=>{
  const {send,ready,port}=await setup(t);
  assert.equal((await send('/')).status,503);
  ready();
  assert.equal((await send('/')).status,200);
  assert.equal((await send('/',null,{Host:'127.0.0.1:'+port})).status,200);
  assert.equal((await send('/',null,{Host:'other.trycloudflare.com'})).status,400);
  assert.equal((await send('//other.example/api/read',{})).status,400);
  assert.equal((await send('/api/read',{}, {Origin:'https://elsewhere.invalid'})).status,403);
  assert.equal((await send('/api/read',{})).status,401);
  assert.equal((await send('/api/report')).status,403);
  assert.equal((await send('/api/report',{})).status,403);
  for(const path of ['/.dev.vars','/sample-registration.xlsx','/.local/test.sqlite','/wrangler.jsonc','/tools/share.mjs'])
    assert.equal((await send(path)).status,404);
});

test('A simulated HTTPS tunnel supports an attendee and an authenticated mobile dashboard',async t=>{
  const {send,event,ready}=await setup(t);
  ready();
  const token=event.qr;
  const form=JSON.parse((await send('/api/form',{token})).raw);
  assert.equal(form.open,true);assert.equal(form.rows,undefined);
  const payload={token,rev:form.rev,name:'Nadia Islam',phone:'01700000048',food:['Chicken sandwich','Water','Brownie']};
  for(let i=0;i<2;i++)assert.equal((await send('/api/check',payload)).status,200);
  const response=await send('/api/login',{id:'1001',password:event.passwords[0]},{'X-Forwarded-Host':'foreign.invalid'});
  assert.equal(response.status,200);
  const cookie=response.headers['set-cookie'][0];
  assert.match(cookie,/HttpOnly; SameSite=Strict; Secure/);
  const auth={Cookie:cookie.split(';')[0]};
  const state=JSON.parse((await send('/api/read',{},auth)).raw);
  assert.equal(state.url,origin+'/?event='+token);
  assert.equal(state.totals.count,1);assert.equal(state.rows[0][4],'Present');
  assert.equal(state.totals.items[1][3],1);
  assert.equal((await send('/api/toggle',{eventId:state.eventId,rev:state.rev},auth)).status,200);
  assert.equal((await send('/api/check',payload)).status,400);
});

test('Mobile share sends only the event link. Practice hints never appear on a live deployment',async()=>{
  const base=readFileSync('src/client.js','utf8')+'\n'+readFileSync('src/actions.js','utf8');
  const make=address=>{
    const sent=[];
    const ui=runInNewContext(base+'\n;({siteNotice,attendeeLink,shareAttendeeLink,set(url,attendance=true){data={url,rights:{attendance}}}})',{
      document:{getElementById(){return {addEventListener(){}}},addEventListener(){}},
      URLSearchParams,location:new URL(address),navigator:{share:async fields=>sent.push(fields)}
    });
    return {ui,sent};
  };
  const {ui,sent}=make(origin),url=origin+'/?event='+'a'.repeat(48);
  ui.set(url);await ui.shareAttendeeLink();
  assert.equal(JSON.stringify(sent),JSON.stringify([{url}]));
  assert.match(ui.siteNotice(true),/Nadia Islam/);
  assert.equal(make('https://casualqr.unit.workers.dev').ui.siteNotice(true),'');
  assert.match(make('http://127.0.0.1:8788').ui.siteNotice(),/this device only/);
  for(const bad of [origin+'/',url+'&a=1',url.replace(host,'elsewhere.test')]){
    ui.set(bad);assert.throws(()=>ui.attendeeLink());
  }
  ui.set(url,false);assert.throws(()=>ui.attendeeLink());
});

test('Dashboard shows a short link only when it is this site\'s own eight-character address',()=>{
  const base=readFileSync('src/client.js','utf8')+'\n'+readFileSync('src/actions.js','utf8');
  const ui=runInNewContext(base+'\n;({shortLink,set(short,attendance=true){data={short,rights:{attendance}}}})',{
    document:{getElementById(){return {addEventListener(){}}},addEventListener(){}},
    URLSearchParams,location:new URL(origin),navigator:{}
  });
  const good=origin+'/j/0a1b2c3d';
  ui.set(good);assert.equal(ui.shortLink(),good);
  for(const bad of [undefined,'',origin+'/j/0a1b2c3',origin+'/j/0a1b2c3d4',origin+'/j/0A1B2C3D',origin+'/j/0a1b2c3d?x=1',
    origin+'/j/0a1b2c3d/','https://elsewhere.test/j/0a1b2c3d',origin+'/?event='+'a'.repeat(48),'javascript:alert(1)',5]){
    ui.set(bad);assert.equal(ui.shortLink(),'');
  }
  ui.set(good,false);assert.equal(ui.shortLink(),'');
});

test('The organizer\'s own short link is shown only in its plain https shape',()=>{
  const base=readFileSync('src/validation.js','utf8').replace(/^export .*$/m,'')+'\n'+readFileSync('src/client.js','utf8')+'\n'+readFileSync('src/actions.js','utf8');
  const ui=runInNewContext(base+'\n;({customShort,set(shortUrl,attendance=true){data={shortUrl,rights:{attendance}}}})',{
    document:{getElementById(){return {addEventListener(){}}},addEventListener(){}},
    URLSearchParams,location:new URL(origin),navigator:{}
  });
  ui.set('https://tinyurl.com/sample26');assert.equal(ui.customShort(),'https://tinyurl.com/sample26');
  for(const bad of [undefined,'','tinyurl.com/sample26','http://tinyurl.com/sample26','https://tinyurl.com/a/b','https://tinyurl.com/sample26?x=1',
    'javascript:alert(1)','https://tinyurl.com/"><script>','https://TINYURL.com/sample26',5,'https://tinyurl.com/'+'a'.repeat(60)]){
    ui.set(bad);assert.equal(ui.customShort(),'');
  }
  ui.set('https://tinyurl.com/sample26',false);assert.equal(ui.customShort(),'');
});

test('A page opened over http on a deployed site moves to https before asking for anything',()=>{
  const bundle=readFileSync('public/app.js','utf8');
  assert.match(readFileSync('public/_headers','utf8'),/Strict-Transport-Security: max-age=31536000/);
  const open=address=>{
    const moved=[],calls=[],stub={addEventListener(){},classList:{add(){},remove(){}},innerHTML:''};
    const url=new URL(address);
    runInNewContext(bundle,{
      URLSearchParams,TextEncoder,TextDecoder,window:stub,setInterval:()=>0,
      document:{...stub,body:stub,getElementById:()=>stub},
      location:{protocol:url.protocol,hostname:url.hostname,host:url.host,pathname:url.pathname,search:url.search,origin:url.origin,replace:u=>moved.push(u)},
      fetch:(...args)=>{calls.push(args[0]);return new Promise(()=>{})}
    });
    return {moved,calls};
  };
  const link='/?event='+'a'.repeat(48);
  const plain=open('http://casualqr.unit.workers.dev'+link);
  assert.deepEqual(plain.moved,['https://casualqr.unit.workers.dev'+link]);assert.equal(plain.calls.length,0);
  const staff=open('http://casualqr.unit.workers.dev/');
  assert.deepEqual(staff.moved,['https://casualqr.unit.workers.dev/']);assert.equal(staff.calls.length,0);
  const secure=open('https://casualqr.unit.workers.dev'+link);
  assert.equal(secure.moved.length,0);assert.deepEqual(secure.calls,['/api/form']);
  const local=open('http://127.0.0.1:8787/');
  assert.equal(local.moved.length,0);assert.deepEqual(local.calls,['/api/read']);
});

test('Submitting the sign-in form sends the login, even though a field named id shadows form.id in browsers',async()=>{
  const bundle=readFileSync('public/app.js','utf8');
  const listeners={},calls=[];
  const stub={addEventListener(){},classList:{add(){},remove(){}},append(){},contains:()=>false,replaceChildren(){},innerHTML:'',textContent:''};
  class FormData{constructor(form){this.form=form}[Symbol.iterator](){return Object.entries(this.form.fields)[Symbol.iterator]()}}
  runInNewContext(bundle,{
    URLSearchParams,TextEncoder,TextDecoder,FormData,window:stub,setInterval:()=>0,setTimeout:()=>0,clearTimeout(){},
    document:{...stub,body:stub,getElementById:()=>stub,addEventListener:(type,fn)=>{listeners[type]=fn}},
    location:{protocol:'https:',hostname:'casualqr.unit.workers.dev',host:'casualqr.unit.workers.dev',pathname:'/',search:'',origin:'https://casualqr.unit.workers.dev'},
    fetch:async(url,init)=>{calls.push([url,JSON.parse(init.body)]);return {ok:false,status:401,json:async()=>({error:'Sign in again.'})}}
  });
  const settle=async()=>{for(let i=0;i<5;i++)await new Promise(done=>setImmediate(done))};
  await settle();
  assert.deepEqual(calls.map(c=>c[0]),['/api/read']);
  // A browser form: the id attribute says "login", but the id property is the Staff ID box.
  const form=name=>({fields:{id:' 1001 ',password:'abcdefghjk'},id:{name:'id',value:'1001'},getAttribute:key=>key==='id'?name:null});
  let prevented=0;
  listeners.submit({target:form('login'),preventDefault(){prevented++}});
  await settle();
  assert.equal(prevented,1);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))),['/api/login',{id:'1001',password:'abcdefghjk'}]);
  // An unknown form sends nothing, and the page still answers the next sign-in.
  listeners.submit({target:form('something-else'),preventDefault(){}});
  await settle();
  assert.equal(calls.length,2);
  listeners.submit({target:form('login'),preventDefault(){}});
  await settle();
  assert.equal(calls.length,3);assert.equal(calls[2][0],'/api/login');
});

test('Attendee form shows only the event questions, an optional email and open-form wording',()=>{
  const base=readFileSync('src/client.js','utf8')+'\n'+readFileSync('src/actions.js','utf8');
  const page={addEventListener(){},innerHTML:''};
  const ui=runInNewContext(base+'\n;({attendee,receipt,eventFields})',{
    document:{getElementById:id=>id==='app'?page:{addEventListener(){}},addEventListener(){}},
    URLSearchParams,location:new URL('https://casualqr.unit.workers.dev/?event='+'a'.repeat(48)),window:{scrollTo(){}}
  });
  const event={name:'Sample <meetup>',date:'2027-01-08',venue:'Dhaka',open:true,rev:3};
  ui.attendee({...event,walkin:true,menu:[['Chicken biryani','Beef tehari']]});
  let html=page.innerHTML;
  assert.match(html,/Sample &lt;meetup&gt;/);assert.match(html,/Full name \*/);assert.match(html,/<legend>Your choice<\/legend>/);
  assert.match(html,/<label>Email · optional<input name="email"[^>]*type="email"/);
  assert.doesNotMatch(html.match(/<input name="email"[^>]*>/)[0],/required/);
  assert.equal(html.split('type="radio"').length-1,3);
  assert.doesNotMatch(html,/Item 1|registration|Nadia/);
  assert.match(html,/<button class="primary">Submit<\/button>/);
  ui.receipt();assert.match(page.innerHTML,/Your response is saved/);
  ui.attendee({...event,walkin:false,menu:[['A','B'],['C','D','E']]});
  html=page.innerHTML;
  assert.match(html,/Full name used for registration \*/);assert.match(html,/<legend>Item 2<\/legend>/);
  assert.equal(html.split('type="radio"').length-1,7);assert.doesNotMatch(html,/Item 3/);
  ui.receipt();assert.match(page.innerHTML,/registration confirmation/);
  // Named questions show their names and a plain Skip. Without names the wording above is unchanged.
  ui.attendee({...event,walkin:true,labels:['Coffee 1','Coffee <2>'],menu:[['Americano','Latte'],['Americano','Cappuccino']]});
  html=page.innerHTML;
  assert.match(html,/<h2>Your order<\/h2>/);assert.match(html,/<legend>Coffee 1<\/legend>/);assert.match(html,/<legend>Coffee &lt;2&gt;<\/legend>/);
  assert.doesNotMatch(html,/Item 1|Item 2|Food choice|Skip this item|Coffee <2>/);
  assert.equal(html.split('>Skip</label>').length-1,2);assert.equal(html.split('type="radio"').length-1,6);
  // Skip first for the second question only: its first choice is Skip, still preselected,
  // and the first question keeps Skip at the end.
  ui.attendee({...event,walkin:true,labels:['Coffee 1','Coffee 2'],skipFirst:[false,true],menu:[['Americano','Latte'],['Americano','Cappuccino']]});
  html=page.innerHTML;
  const order=i=>[...html.matchAll(new RegExp('name="i'+i+'" value="([^"]*)" (checked)?','g'))].map(m=>(m[1]||'Skip')+(m[2]?'*':''));
  assert.deepEqual(order(0),['Americano','Latte','Skip*']);
  assert.deepEqual(order(1),['Skip*','Americano','Cappuccino']);
  assert.equal(html.split('class="choices skip-first"').length-1,1);assert.equal(html.split('class="choices"').length-1,1);
  ui.attendee({...event,walkin:true,open:false,menu:[['A','B']]});
  assert.match(page.innerHTML,/This form is closed/);assert.doesNotMatch(page.innerHTML,/<form/);
  // A must-choose first question: its options only, none preselected, each marked required for the
  // browser. The second question keeps Skip first and preselected.
  ui.attendee({...event,walkin:true,labels:['Coffee 1','Coffee 2'],required:[true,false],skipFirst:[false,true],menu:[['Americano','Latte','Mocha'],['Americano','Cappuccino']]});
  html=page.innerHTML;
  const radios=i=>[...html.matchAll(new RegExp('name="i'+i+'" value="([^"]*)" (checked|required)?','g'))].map(m=>(m[1]||'Skip')+(m[2]?':'+m[2]:''));
  assert.deepEqual(radios(0),['Americano:required','Latte:required','Mocha:required']);
  assert.deepEqual(radios(1),['Skip:checked','Americano','Cappuccino']);
  assert.match(html,/<legend>Coffee 1 \*<\/legend>/);assert.match(html,/<legend>Coffee 2<\/legend>/);
  assert.match(html,/class="choices no-skip"/);assert.match(html,/You can skip where Skip is offered/);
  ui.attendee({...event,walkin:true,required:[true],menu:[['A','B']]});
  assert.match(page.innerHTML,/<p>Pick one option\.<\/p>/);assert.doesNotMatch(page.innerHTML,/>Skip</);
  assert.equal(JSON.stringify(ui.eventFields({name:'N',date:'2027-01-08',venue:'V',walkin:'on',shortUrl:'tinyurl.com/x',extra:'x'})),
    JSON.stringify({name:'N',date:'2027-01-08',venue:'V',walkin:true,shortUrl:'tinyurl.com/x'}));
  assert.equal(JSON.stringify(ui.eventFields({name:'N',date:'2027-01-08',venue:'V'})),JSON.stringify({name:'N',date:'2027-01-08',venue:'V',walkin:false,shortUrl:''}));
});
