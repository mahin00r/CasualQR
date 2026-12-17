// Run with Node 24+ from any folder. No real accounts, database or cloud calls.
import {spawn, execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {cpSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import {DOMParser} from '../tests/xml-test-adapter.mjs';

const project = resolve(import.meta.dirname, '..');
const host = '127.0.0.1';
let stage = 'prepare the local test';
const check = ok => { if (!ok) throw Error(); };
const pass = message => console.log('  OK  ' + message);

function prepare(dir) {
  // Copy only project inputs. Never copy the working .dev.vars, database or secrets.
  for (const name of ['package.json', 'THIRD-PARTY.txt', 'src', 'migrations', 'sample-registration.xlsx',
    'tools/build.mjs', 'tools/assets.mjs', 'tools/credentials.mjs', 'tools/db.mjs', 'tools/accounts.mjs', 'tools/serve.mjs', 'tools/qr-lib.mjs', 'tools/local.mjs']) {
    cpSync(join(project, name), join(dir, name), {recursive:true});
  }
  const run = (...args) => execFileSync(process.execPath, args, {
    cwd:dir, stdio:['ignore','pipe','ignore'], encoding:'utf8', timeout:30_000, windowsHide:true
  });
  run('tools/build.mjs');
  const output = run('tools/accounts.mjs', 'local');
  const passwords = new Map();
  for (const [,id,pw] of output.matchAll(/^(\d{4})[ \t]+(\S+)\r?$/gm)) passwords.set(id,pw);
  check(passwords.size === 4);
  return passwords;
}

async function localPort() {
  const probe = createServer().listen(0,host);
  await once(probe,'listening');
  const {port} = probe.address();
  await new Promise(resolve => probe.close(resolve));
  return port;
}

function bundledTools(script) {
  // Use the actual browser bundle with a fixture XML parser. Pause automatic
  // sign-in and capture the two downloads in memory instead of opening a browser.
  const stub = {addEventListener(){}, classList:{add(){},remove(){}}};
  const context = {
    DOMParser, Blob, DecompressionStream, TextDecoder, TextEncoder, URLSearchParams,
    window:stub, document:{...stub, body:stub, getElementById:()=>stub},
    location:{search:''}, fetch:()=>new Promise(()=>{}),
    // The dashboard schedules its live refresh at load. Nothing runs in this check.
    setInterval:()=>0
  };
  return runInNewContext(script + `
    ;({
      BUILD_VERSION, openRosterWorkbook, suggestedHeader, guessRosterMap, rosterPreview,
      qrsvg, csvMatrix,
      async files(snapshot) {
        const files = {};
        freshReport = async () => snapshot;
        download = (filename, bytes) => { files[filename.split('.').pop()] = bytes; };
        await excelReport();
        await orderCsv();
        return files;
      }
    })
  `,context,{timeout:5000});
}

async function exercise(dir, origin, passwords) {
  const version = JSON.parse(readFileSync(join(dir,'package.json'),'utf8')).version;
  const get = path => fetch(origin+path, {redirect:'error', signal:AbortSignal.timeout(8000)});
  async function asset(path, type) {
    const response = await get(path);
    check(response.ok && response.headers.get('content-type')?.includes(type));
    const text = await response.text();
    check(text.length > 0);
    return text;
  }
  const sessions = new Map();
  async function post(id, action, payload = {}, expected = 200, clientVersion = version) {
    const response = await fetch(origin+'/api/'+action, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
      headers:{
        Origin:origin, 'Content-Type':'application/json', 'X-CasualQR':'1',
        'X-CasualQR-Version':clientVersion, Cookie:sessions.get(id) || ''
      },
      body:JSON.stringify(payload)
    });
    check(response.status === expected);
    if (action === 'login' && response.ok) {
      const cookie = response.headers.get('set-cookie');
      check(cookie && /HttpOnly/i.test(cookie));
      sessions.set(id,cookie.split(';')[0]);
    }
    return response.json();
  }
  const login = id => post(id,'login',{id,password:passwords.get(id)});
  const admin = '1001', second = '1002', door = '2001', cafe = '2002', publicUser = '';
  const revision = view => ({eventId:view.eventId, rev:view.rev});

  stage = 'load the site and match app versions';
  const html = await asset('/','text/html');
  check(html.includes('CasualQR') && html.includes('/app.js') && html.includes('/style.css'));
  await asset('/style.css','text/css');
  const script = await asset('/app.js','javascript');
  check(script === readFileSync(join(dir,'public/app.js'),'utf8'));
  const ui = bundledTools(script);
  check(ui.BUILD_VERSION === version);
  await post(publicUser,'read',{},409,'stale');
  pass('Site loads and rejects outdated clients');

  stage = 'sign in and protect staff data';
  await post(publicUser,'read',{},401);
  await post(admin,'login',{id:admin,password:passwords.get(second)},401);
  let view = await login(admin);
  check(view.version === version && view.rights.admin && view.rows.length === 0);
  check((await login(second)).rights.admin);
  pass('Admin sign-in and private roster');

  stage = 'read and import the sample Excel workbook';
  const sheets = await ui.openRosterWorkbook(readFileSync(join(dir,'sample-registration.xlsx')));
  const sheet = sheets.find(s=>s.name==='Registration');
  const matrix = await sheet.read();
  const header = ui.suggestedHeader(matrix);
  const map = ui.guessRosterMap(matrix[header]);
  const extras = ['Registration ID','Team'].map(n=>matrix[header].indexOf(n));
  check(extras.every(i=>i>=0));
  const {list, source, errors, skipped} = ui.rosterPreview(matrix,sheet.name,header,map,extras);
  check(!errors.length && list.length===5 && skipped===3);
  view = await post(admin,'event',{...revision(view),name:'Test meetup',date:'2027-01-01',venue:'Dhaka'});
  view = await post(admin,'import',{...revision(view),list,source});
  check(view.rows.length===5 && JSON.stringify(view.source)===JSON.stringify(source));
  pass('Excel import kept five approved rows and skipped three');

  stage = 'check in with the QR link and prevent duplicate orders';
  view = await post(admin,'toggle',revision(view));
  const url = new URL(view.url);
  check(url.origin===origin && ui.qrsvg(url.href).includes('<path'));
  await asset(url.pathname+url.search,'text/html');
  const token = url.searchParams.get('event');
  const form = await post(publicUser,'form',{token});
  check(form.open && !form.rows && !form.source && form.menu.length===3);
  check(form.menu.every(group=>group.length===4));
  const food = form.menu.map(group=>group[0]);
  const person = list.find(r=>r.phone);
  const order = {...person,token,food,rev:form.rev};
  check((await post(publicUser,'check',order)).ok);
  await post(publicUser,'check',order);
  const guest = {...order,name:'Unlisted Example',phone:'01800009999',food:[food[0],'','']};
  await post(publicUser,'check',guest);
  view = await post(admin,'read');
  const held = view.rows.find(r=>r[3]==='Unlisted');
  check(held && view.rows.length===6 && view.totals.count===1 && view.totals.hold===1);
  check(view.totals.items.every(group=>group[0]===1));
  pass('QR link, three selections, duplicate prevention and held order');

  stage = 'verify co-admin permissions and guest approval';
  const desk = await login(door), kitchen = await login(cafe);
  check(!desk.rights.admin && desk.rows && !desk.source && !JSON.stringify(desk).includes(person.phone));
  check(!kitchen.rows && !kitchen.source && !kitchen.url && !kitchen.rights.admin);
  check(kitchen.orderNames[0][0][0].name===person.name);
  const approval = {...revision(view),id:held[0]};
  await post(door,'approve',approval,403);
  await post(cafe,'approve',approval,403);
  view = await post(second,'approve',approval);
  check(view.totals.count===2 && view.totals.hold===0);
  check(view.orderNames[0][0].some(p=>p.kind==='Guest' && p.name===guest.name));
  pass('Both co-admin views and admin-only guest approval');

  stage = 'reopen the Excel download and check the café quantities';
  const {xlsx,csv} = await ui.files(await post(admin,'read'));
  const output = await ui.openRosterWorkbook(xlsx);
  const tab = name => output.find(s=>s.name===name).read();
  const roster = await tab('Updated roster');
  const start = roster.findIndex(r=>r.includes('Registration ID') && r.includes('Team'));
  check(start>=0 && roster.length===start+1+list.length);
  source.rows.forEach((original,i)=>{
    const exported = roster[start+1+i];
    check(original.every((v,j)=>String(v)===exported[j]));
  });
  const present = roster.find(r=>r.includes(person.name) && r.includes('Present'));
  check(present && present.includes('Confirmed') && food.every(v=>present.includes(v)));
  check((await tab('Attendance')).some(r=>r.includes(guest.name) && r.includes('Guest')));
  check((await tab('Order details')).filter(r=>r.includes('Confirmed')).length===4);
  const cafeRows = ui.csvMatrix(csv).slice(1);
  check(cafeRows.length===12 && !csv.includes(person.name) && !csv.includes(person.phone));
  check(cafeRows.every(([group,choice,qty])=>Number(qty)===(choice===food[group-1] ? (group==='1'?2:1) : 0)));
  pass('Updated Excel roster, order details and café totals');

  stage = 'close check-in and invalidate staff sessions';
  view = await post(admin,'toggle',revision(view));
  check(!view.open && !(await post(publicUser,'form',{token})).open);
  await post(publicUser,'check',order,400);

  stage = 'run an open form with one food question and an optional email';
  // No approved list. Everyone who submits is counted at once, each phone once.
  await post(door,'new',{...revision(view),name:'Open form test',date:'2027-01-02',venue:'Dhaka',walkin:true},403);
  view = await post(admin,'new',{...revision(view),name:'Open form test',date:'2027-01-02',venue:'Dhaka',walkin:true});
  check(view.walkin===true && view.rows.length===0);
  await post(publicUser,'form',{token},404);
  const dishes = ['Chicken biryani','Beef tehari','Vegetable khichuri'];
  view = await post(admin,'menu',{...revision(view),menu:[dishes],labels:['Main dish']});
  view = await post(admin,'toggle',revision(view));
  const openToken = new URL(view.url).searchParams.get('event');
  const openForm = await post(publicUser,'form',{token:openToken});
  check(openForm.open && openForm.walkin===true && openForm.menu.length===1 && !openForm.rows);
  check(openForm.labels.length===1 && openForm.labels[0]==='Main dish');
  const answer = (name,phone,choice,email='') => ({token:openToken,rev:openForm.rev,name,phone,email,food:[choice]});
  const mail = 'walkin@example.com', localPhone = '01700000048';
  await post(publicUser,'check',answer('Bad Email','01700000070',dishes[0],'not-an-email'),400);
  await post(publicUser,'check',{...answer('Old Shape','01700000070',dishes[0]),food:[dishes[0],'','']},400);
  check((await post(publicUser,'check',answer('Walk-in One','০১৭০০০০০০৪৮',dishes[1],mail))).ok);
  await post(publicUser,'check',answer('Walk-in One','+8801700000048',dishes[0]));
  await post(publicUser,'check',answer('Walk-in Two','01700000049',dishes[1]));
  await post(publicUser,'check',answer('Walk-in Three','01700000050',''));
  view = await post(admin,'read');
  check(view.rows.length===3 && view.rows.every(r=>r[3]==='Guest' && r[4]==='Present'));
  check(view.rows.find(r=>r[6]===localPhone)[11]===mail && view.totals.count===2 && view.totals.hold===0);
  check(JSON.stringify(view.totals.items)===JSON.stringify([[0,2,0]]));
  const deskOpen = await login(door), kitchenOpen = await login(cafe);
  check(deskOpen.rows.length===3 && deskOpen.rows.every(r=>r.length===13 && r[11]===''));
  check(![deskOpen,kitchenOpen,openForm].some(v=>JSON.stringify(v).includes(mail) || JSON.stringify(v).includes(localPhone)));
  const openFiles = await ui.files(view);
  const openBook = await ui.openRosterWorkbook(openFiles.xlsx);
  const openTab = name => openBook.find(s=>s.name===name).read();
  const sheetPeople = await openTab('Attendance');
  const sheetRow = sheetPeople.find(r=>r.includes('Walk-in One'));
  check(sheetRow && sheetRow.includes(localPhone) && sheetRow.includes(mail) && sheetRow.includes(dishes[1]));
  // The question name replaces Item 1 in the workbook and the café file.
  check(sheetPeople.some(r=>r.includes('Main dish') && r.includes('Email')) && !sheetPeople.some(r=>r.includes('Item 1')));
  const sheetTotals = await openTab('Orders');
  const openCafe = ui.csvMatrix(openFiles.csv).slice(1);
  check(openCafe.length===3 && !openFiles.csv.includes('Walk-in') && !openFiles.csv.includes(mail) && !openFiles.csv.includes(localPhone));
  // Dashboard, private workbook and café file must agree for every option.
  dishes.forEach((dish,k)=>{
    const qty = String(view.totals.items[0][k]);
    check(openCafe[k][0]==='Main dish' && openCafe[k][1]===dish && openCafe[k][2]===qty);
    check(sheetTotals.find(r=>r[0]==='Main dish' && r[1]===dish)[4]===qty);
  });
  // Staff add two spare portions with the plus button. The café file and workbook show the final
  // quantity, the counted responses stay as they were, and the café account cannot change them.
  await post(cafe,'adjust',{eventId:view.eventId,item:0,choice:1,by:1},403);
  await post(door,'adjust',{eventId:view.eventId,item:0,choice:1,by:1});
  view = await post(admin,'adjust',{eventId:view.eventId,item:0,choice:1,by:1});
  check(view.adjust[0][1]===2 && view.totals.items[0][1]===2 && view.rows.length===3);
  const spare = await ui.files(view);
  check(ui.csvMatrix(spare.csv).slice(1)[1][2]==='4');
  const spareBook = await ui.openRosterWorkbook(spare.xlsx);
  const spareRow = (await spareBook.find(s=>s.name==='Orders').read()).find(r=>r[1]===dishes[1]);
  check(spareRow[4]==='2' && spareRow[6]==='2' && spareRow[7]==='4');
  view = await post(admin,'toggle',revision(view));
  await post(publicUser,'check',answer('Late Person','01700000051',dishes[0]),400);
  pass('Open form, one named food question, optional email, quantity changes and matching exports');

  stage = 'invalidate staff sessions';
  for(const id of sessions.keys()){
    await post(id,'logout');
    // Replay the old cookie to confirm that the server revoked it.
    await post(id,'read',{},401);
  }
  pass('Closed check-in and four signed-out accounts');
}

async function main() {
  const dir = mkdtempSync(join(tmpdir(),'casualqr-smoke-'));
  let server, closed;
  try {
    const passwords = prepare(dir);
    stage = 'start the isolated rehearsal server';
    const port = await localPort();
    server = spawn(process.execPath,['tools/local.mjs'],{
      cwd:dir, env:{...process.env,PORT:String(port)}, windowsHide:true,
      stdio:['ignore','pipe','ignore']
    });
    closed = new Promise(resolve=>server.once('close',resolve));
    const ready = once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
    const out = await Promise.race([ready,closed,once(server,'error')]);
    check(Array.isArray(out) && String(out[0]).includes('CasualQR'));
    await exercise(dir,'http://'+host+':'+port,passwords);
  } finally {
    if(server){
      if(server.exitCode===null && server.signalCode===null) server.kill();
      await closed;
    }
    rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
}

try {
  await main();
  console.log('CasualQR local checks passed. Temporary records removed.');
} catch {
  // Never log unexpected server bodies, account output, session cookies or QR URLs.
  console.error('CasualQR could not '+stage+'. Check Node 24+ and run npm test for diagnostics.');
  process.exitCode = 1;
}
