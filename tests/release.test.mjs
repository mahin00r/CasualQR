import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,copyFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {checkPublic} from '../tools/assets.mjs';
import {checkDeployConfig,isDatabaseId} from '../tools/deploy-config.mjs';
import {generate} from '../tools/credentials.mjs';
import {VERSION} from '../src/version.js';
import {runInNewContext} from 'node:vm';
import {initial_,view_,row_} from '../src/logic.js';

function temp(t){
 const dir=mkdtempSync(join(tmpdir(),'casualqr-check-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}));
 return dir;
}
function run(dir,tool,...args){
 return spawnSync(process.execPath,[resolve('tools',tool+'.mjs'),...args],{cwd:dir,stdio:'ignore',timeout:12000,windowsHide:true}).status;
}
test('Build, browser, Worker and package version agree',()=>{
 const pkg=JSON.parse(readFileSync('package.json','utf8'));
 assert.equal(VERSION,pkg.version);
 assert.ok(readFileSync('public/app.js','utf8').includes('const BUILD_VERSION='+JSON.stringify(VERSION)+';'));
 checkPublic();
});
test('Release guard rejects an unexpected file, leaving its contents alone',t=>{
 const dir=temp(t);
 const file=join(dir,'guest-list.xlsx');
 writeFileSync(file,'fictional data');
 assert.throws(()=>checkPublic(false,dir),/Unexpected file/);
 assert.equal(readFileSync(file,'utf8'),'fictional data');
});
test('D1 setup refuses placeholder IDs, preserves an existing binding and keeps secrets out of config',t=>{
 const dir=temp(t);
 copyFileSync('wrangler.example.jsonc',join(dir,'wrangler.example.jsonc'));
 assert.equal(isDatabaseId('00000000-0000-0000-0000-000000000000'),false);
 assert.equal(run(dir,'configure','invalid'),1);
 const file=join(dir,'wrangler.jsonc');
 assert.equal(existsSync(file),false);
 const id='12345678-abcd-4321-8888-123456789012';
 assert.equal(run(dir,'configure',id),0);
 assert.equal(run(dir,'configure','fedcba98-abcd-4321-8888-123456789012'),1);
 const cfg=JSON.parse(readFileSync(file,'utf8'));
 assert.equal(checkDeployConfig(cfg).database_id,id);
 assert.throws(()=>checkDeployConfig({...cfg,vars:{STAFF:'forbidden'}}));
 assert.throws(()=>checkDeployConfig({...cfg,assets:{directory:'./private'}}));
});
test('Four practice accounts differ on every run and local setup refuses an accidental overwrite',t=>{
 const first=generate(),second=generate();
 assert.deepEqual(first.ids,['1001','1002','2001','2002']);
 assert.equal(new Set([...first.passwords,...second.passwords]).size,8);
 assert.equal(first.STAFF.split(':').length,4);
 assert.ok([...first.passwords,...second.passwords].every(p=>/^[a-hjkmnp-z2-9]{10}$/.test(p)&&!first.STAFF.includes(p)));
 // Every symbol turns up across many runs, and none of the look-alikes ever does.
 const seen=new Set(Array.from({length:60},()=>generate().passwords.join('')).join(''));
 assert.equal(seen.size,31);assert.ok(!/[01ilo]/.test([...seen].join('')));
 const dir=temp(t);
 assert.equal(run(dir,'accounts','local'),0);
 const vars=readFileSync(join(dir,'.dev.vars'),'utf8');
 assert.equal(run(dir,'accounts','local'),1);
 assert.ok(readFileSync(join(dir,'.dev.vars'),'utf8')===vars);
 assert.equal(existsSync(join(dir,'.secrets.production.json')),false);
});
test('Dashboard markup shows registered arrivals, guests, held quantities and confirmed selections separately',()=>{
 const s=initial_();
 const rows=[row_(1,'Registered','','Participant'),row_(2,'Guest A','','Guest'),row_(3,'Walk in','','Unlisted')];
 for(const r of rows){r[4]=r[3]==='Unlisted'?'Review':'Present';r[7]=s.menu[0][0]}
 rows[0][8]=s.menu[1][0];
 const view=view_(s,rows,0);
 const nodes={},node=id=>nodes[id]??={addEventListener(){},innerHTML:''};
 const app=runInNewContext(readFileSync('src/client.js','utf8')+'\n;({run(v){data=v;attendance();return $(\'content\').innerHTML},orders})',
 {document:{getElementById:node},location:{search:''},URLSearchParams});
 assert.match(app.run(view),/Confirmed headcount · <b>2<\/b> \(1 registered \+ 1 guests\)/);
 app.orders();
 assert.match(nodes.content.innerHTML,/2 confirmed orders.*3 selections.*1 orders? on hold/);
 assert.match(nodes.content.innerHTML,/1 on hold, excluded/);
});
test('Open form dashboard counts responses, shows one food question and offers the option-per-line menu editor',()=>{
 const s={...initial_(),walkin:true,menu:[['Chicken biryani','Beef tehari','Vegetable khichuri']]};
 const rows=[row_(1,'Guest A','','Guest'),row_(2,'Guest B','','Guest')];
 rows.forEach((r,i)=>{r[4]='Present';r[5]='2027-01-08 1'+(8+i)+':05:00';r[6]='0170000000'+i;r[7]=i?'Beef tehari':'';r[11]=i?'b@example.com':''});
 const nodes={},node=id=>nodes[id]??={addEventListener(){},innerHTML:''};
 const app=runInNewContext(readFileSync('src/client.js','utf8')+'\n;({show(v,f){data=v;f==="menu"?menu():f==="orders"?orders():attendance();return $(\'content\').innerHTML},menuFromForm})',
 {document:{getElementById:node},location:{search:''},URLSearchParams});
 const html=app.show(view_(s,rows,0));
 assert.match(html,/Total responses · <b>2<\/b>/);assert.match(html,/Responses/);assert.match(html,/7:05 pm/);
 assert.doesNotMatch(html,/Confirmed headcount|\/ 0<\/span>/);
 const orders=app.show(view_(s,rows,0),'orders');
 assert.match(orders,/class="groups n1"/);assert.match(orders,/1 confirmed orders.*1 selections.*0 orders on hold/);
 assert.doesNotMatch(orders,/Item 2/);
 const editor=app.show(view_(s,rows,0),'menu');
 assert.match(editor,/name="m0"[^>]*disabled[^>]*>Chicken biryani\nBeef tehari\nVegetable khichuri<\/textarea>/);
 assert.match(editor,/name="m2"/);assert.doesNotMatch(editor,/Save menu/);
 assert.equal(JSON.stringify(app.menuFromForm({m0:' Tea \r\n\r\nCoffee\n',m1:'  \n',m2:'Cake\nFruit'})),JSON.stringify({menu:[['Tea','Coffee'],['Cake','Fruit']]}));
 // Names go with the questions that have options. A used question without a name keeps its Item number.
 assert.equal(JSON.stringify(app.menuFromForm({t0:' Drink ',m0:'Tea\nCoffee',t1:'Unused',m1:'',t2:'',m2:'Cake\nFruit'})),
   JSON.stringify({menu:[['Tea','Coffee'],['Cake','Fruit']],labels:['Drink','Item 2']}));
 // The Skip-first tick is sent only when a used question has it, one value per used question.
 assert.equal(JSON.stringify(app.menuFromForm({m0:'Tea\nCoffee',s0:'on',m1:'',s1:'on',m2:'Cake\nFruit'})),
   JSON.stringify({menu:[['Tea','Coffee'],['Cake','Fruit']],skipFirst:[true,false]}));
 const ticked=app.show(view_({...s,open:false,skipFirst:[true]},[],0),'menu');
 assert.match(ticked,/name="s0" checked/);assert.doesNotMatch(ticked,/name="s1" checked/);
 // Must-choose is sent per used question. It wins over Skip first on the same question.
 assert.equal(JSON.stringify(app.menuFromForm({m0:'Tea\nCoffee',r0:'on',s0:'on',m1:'Cake\nFruit',s1:'on'})),
   JSON.stringify({menu:[['Tea','Coffee'],['Cake','Fruit']],skipFirst:[false,true],required:[true,false]}));
 assert.equal(JSON.stringify(app.menuFromForm({m0:'Tea\nCoffee',r0:'on',s0:'on'})),JSON.stringify({menu:[['Tea','Coffee']],required:[true]}));
 const must=app.show(view_({...s,open:false,required:[true]},[],0),'menu');
 assert.match(must,/name="r0" checked/);assert.doesNotMatch(must,/name="r1" checked/);
 const named={...s,labels:['Coffee <1>'],menu:[['Americano','Latte']]};
 const cups=[row_(1,'Guest A','','Guest')];cups[0][4]='Present';cups[0][7]='Latte';
 const shown=app.show(view_(named,cups,0),'orders');
 assert.match(shown,/<h2>Coffee &lt;1&gt;<\/h2>/);assert.doesNotMatch(shown,/Item 1|Coffee <1>/);
 const form=app.show(view_({...named,open:false},[],0),'menu');
 assert.match(form,/name="t0"[^>]*value="Coffee &lt;1&gt;"/);assert.match(form,/name="t2"[^>]*value=""[^>]*placeholder="Item 3"/);
 assert.match(form,/Save menu/);
 // Orders: minus and plus for staff who may change quantities, the final number, and a print sheet
 // with only the final quantities. Staff without the permission see the number and no buttons.
 const cup={...initial_(),walkin:true,labels:['Coffee 1'],menu:[['Americano','Latte <x>']]};
 const drinkers=[row_(1,'Guest A','','Guest'),row_(2,'Guest B','','Guest')];
 drinkers.forEach(r=>{r[4]='Present';r[7]='Americano'});
 const changes=[{item:0,choice:0,delta:2},{item:0,choice:1,delta:1}];
 const page=app.show({...view_(cup,drinkers,0,changes),generatedAt:'2026-12-18T08:00:00Z'},'orders');
 assert.match(page,/2 confirmed orders.*2 selections.*<b>5 to order<\/b> after changes/s);
 assert.match(page,/data-a="adj:0-0-down" aria-label="One less" >−<\/button>\s*<b class="qty">4<\/b>\s*<button type="button" class="step" data-a="adj:0-0-up"/);
 assert.match(page,/Counted 2 · changed by \+2/);assert.match(page,/Counted 0 · changed by \+1/);
 assert.match(page,/data-a="print"/);assert.match(page,/<h2>Coffee 1<\/h2><strong>5<\/strong>/);
 const sheet=page.slice(page.indexOf('class="print-sheet"'));
 assert.match(sheet,/Final quantities to order<\/b> · 18 Dec 2026, 14:00 Dhaka/);
 assert.match(sheet,/<span>Americano<\/span><b>4<\/b>/);assert.match(sheet,/<span>Latte &lt;x&gt;<\/span><b>1<\/b>/);
 assert.match(sheet,/class="print-row total"><span>Total<\/span><b>5<\/b>/);assert.match(sheet,/2 people ordered\. Quantities include changes made by staff\./);
 assert.doesNotMatch(sheet,/Guest A|0170|data-a=/);
 // An option at zero cannot go lower. Without changes there is no "after changes" note.
 const plain=app.show({...view_(cup,drinkers,0),generatedAt:'2026-12-18T08:00:00Z'},'orders');
 assert.match(plain,/data-a="adj:0-1-down" aria-label="One less" disabled>/);assert.doesNotMatch(plain,/after changes|changed by/);
 const cafeView=app.show({...view_(cup,drinkers,3,changes),generatedAt:'2026-12-18T08:00:00Z'},'orders');
 assert.doesNotMatch(cafeView,/data-a="adj:|class="stepper"/);assert.match(cafeView,/<span>Americano<\/span><b>4<\/b><\/span>/);
 // Attendance: admins get tick boxes and Remove selected, every staff member with the list gets a
 // flag button, and a flagged person is marked. A co-admin has no tick boxes and no remove button.
 const listed=[row_(1,'Guest <A>','','Guest'),row_(2,'Listed B','','Participant')];
 listed[0][4]='Present';listed[0][5]='2027-01-08 18:05:00';listed[0][6]='01700000001';listed[0][12]='1';
 assert.match(app.show(view_({...initial_(),walkin:true},listed,0)),/<option value="Flagged"/);
 const adminList=nodes.records.innerHTML;
 assert.match(adminList,/id="pickPage"/);assert.match(adminList,/data-a="removepicked" disabled>/);assert.match(adminList,/0 selected/);
 assert.match(adminList,/class="pick" data-pick="1" aria-label="Select Guest &lt;A&gt;"\s+>/);
 // A person from the imported list who has not checked in cannot be ticked.
 assert.match(adminList,/class="pick" data-pick="2"[^>]*disabled>/);
 assert.match(adminList,/<tr class=" marked">/);assert.match(adminList,/class="icon flagbtn on" data-a="mark:1" aria-label="Remove flag from Guest &lt;A&gt;" aria-pressed="true"/);
 assert.match(adminList,/class="icon flagbtn" data-a="mark:2" aria-label="Flag Listed B" aria-pressed="false"/);
 app.show(view_({...initial_(),walkin:true},listed,2));
 const doorList=nodes.records.innerHTML;
 assert.doesNotMatch(doorList,/class="pick"|pickPage|removepicked/);assert.match(doorList,/data-a="mark:1"/);
 // A door co-admin has no order totals. The card says so and never shows a number it was not given.
 const door=app.show(view_({...s,access:[{attendance:true,orders:false,details:false},s.access[1]]},rows,2));
 assert.match(door,/Shown with Orders access/);assert.doesNotMatch(door,/example\.com/);
});
