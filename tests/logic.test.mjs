import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {test} from 'node:test';
const src=f=>fs.readFileSync(f,'utf8');
import {initial_,row_,check_,summary_,view_,change_,phone_,email_,shortUrl_,adjust_,adjustments_,mark_,remove_} from '../src/logic.js';
const ctx=vm.createContext({});
vm.runInContext(src('src/csv.js'),ctx);
const {parseCSV,csvText}=ctx;
const init=()=>({...initial_(),open:true,date:'2026-12-17'});
const offer=(s,name='Nadia Islam',phone='01700000048')=>({name,phone,food:s.menu.map(g=>g[0]),rev:s.rev});
test('Normalize local, country code, Bengali and spreadsheet phone variants',()=>{
  for(const n of ['+880 1700-000048','০১৭০০০০০০৪৮','8801700000048','1700000048','008801700000048'])assert.equal(phone_(n),'01700000048');
  for(const n of ['','0123','111','123456789012345'])assert.throws(()=>phone_(n))
});
test('Match a unique name when phone unavailable, ignore spaces and case, keep flag empty',()=>{
  const s=init(),rows=[row_(1,'Nadia Islam','','Participant')];
  assert.equal(check_(s,rows,offer(s,'  NADIA   Islam '),'now')[4],'Present');
  assert.equal(rows[0][10],'');assert.equal(rows.length,1)
});
test('Two matching names require a unique corresponding phone',()=>{
  const s=init(),rows=[row_(1,'Nadia Islam','','Participant'),row_(2,'Nadia Islam','01700000048','Participant')];
  assert.equal(check_(s,rows,offer(s),'now')[0],'2');
  assert.equal(check_(s,rows,offer(s,'Nadia Islam','01700000049'),'now')[10],'Ambiguous name')
});
test('Unknown participant and wrong phone go to review, orders held until approval',()=>{
  const s=init(),rows=[row_(1,'Nadia Islam','01700000011','Participant')];
  assert.equal(check_(s,rows,offer(s),'now')[10],'Phone mismatch');
  let r=check_(s,rows,offer(s,'Unknown Name','01700000049'),'now');
  assert.equal(r[3],'Unlisted');assert.equal(summary_(s,rows).count,0);
  for(const slot of [2,3])assert.throws(()=>change_(s,rows,slot,'approve',{id:r[0],rev:0}),/Admin/);
  change_(s,rows,1,'approve',{id:r[0],rev:0});
  assert.equal(summary_(s,rows).count,1);assert.equal(summary_(s,rows).hold,1);
  assert.throws(()=>change_(s,rows,0,'approve',{id:r[0],rev:0}))
});
test('Invalid fields, formula-like text, stale form and closed event fail',()=>{
  const s=init(),rows=[];
  for(let bad of [{name:''},{name:'=1+1'},{phone:' '},{food:['invalid','','']},{food:[]},{rev:9}])assert.throws(()=>check_(s,rows,{...offer(s),...bad},'now'));
  s.open=false;assert.throws(()=>check_(s,rows,offer(s),'now'));assert.equal(rows.length,0)
});
test('Co-admin restrictions are enforced on data and writes, including revocation',()=>{
  let s=init(),rows=[row_(1,'Test Name','01700000048','Participant')];
  assert.equal(view_(s,rows,2).rows[0][2],'•••• 0048');
  assert.equal(view_(s,rows,3).rows,undefined);
  for(let op of ['menu','event','access','import','toggle','approve'])assert.throws(()=>change_(s,rows,2,op,{}),/Admin/);
  change_(s,rows,0,'access',{rev:0,access:[{attendance:true},{}]});
  assert.equal(view_(s,rows,2).totals,undefined);
  assert.throws(()=>view_(s,rows,3));assert.throws(()=>view_(s,rows,-1))
});
test('Filtered CSV parsing, quoted commas, unknown approval states, no extra columns',()=>{
 let raw='\ufeffname,phone_number,approval_status,email\r\n"Test, One",01700000001,approved,private\r\nTwo,,waitlist,private\r\nThree,,declined,private\r\nFour,,Going,private';
 let v=parseCSV(raw);assert.equal(v.skipped,2);assert.equal(v.list[0].name,'Test, One');assert.equal(v.phones,1);assert(!JSON.stringify(v.list).includes('private'));
 assert.equal(parseCSV('Name\nApproved Person').hasStatus,false);assert.throws(()=>parseCSV('Name,status\nX,pending'));
 assert.match(csvText([['=1+1']]),/'=1/)
});
test('Admin menu and CSV replacement lock after first submission',()=>{
 const s=init(),rows=[];s.open=false;
 change_(s,rows,0,'import',{rev:0,list:[{name:'Nadia Islam'}]});
 change_(s,rows,0,'menu',{rev:1,menu:s.menu});change_(s,rows,1,'toggle',{rev:2});
 check_(s,rows,offer(s),'now');
 assert.throws(()=>change_(s,rows,0,'menu',{rev:3,menu:s.menu}));
 assert.throws(()=>change_(s,rows,0,'import',{rev:3,list:[]}));
});
test('Open form counts a walk-in at once, keeps the first order on a retry and needs no list',()=>{
  const s={...initial_(),date:'2026-12-17'},rows=[];
  assert.equal(s.walkin,false);
  assert.throws(()=>change_(s,rows,0,'toggle',{rev:0}),/approved list/);
  for(const walkin of ['yes',1,null])assert.throws(()=>change_(s,rows,0,'event',{rev:0,name:'Open meetup',date:'2026-12-17',venue:'Dhaka',walkin}));
  for(const slot of [2,3])assert.throws(()=>change_(s,rows,slot,'event',{rev:0,name:'Open meetup',date:'2026-12-17',venue:'Dhaka',walkin:true}),/Admin/);
  change_(s,rows,0,'event',{rev:0,name:'Open meetup',date:'2026-12-17',venue:'Dhaka',walkin:true});
  // Saving event details without the setting keeps the chosen mode.
  change_(s,rows,1,'event',{rev:1,name:'Open meetup',date:'2026-12-17',venue:'Dhaka'});
  assert.equal(s.walkin,true);
  change_(s,rows,0,'toggle',{rev:2});assert.equal(s.open,true);
  const first=check_(s,rows,{...offer(s,'Walk In','০১৭০০০০০০৪৮'),email:' Walk.In@example.com '},'t1');
  assert.deepEqual(first.slice(3,12),['Guest','Present','t1','01700000048','Chicken sandwich','Iced latte','Brownie','','Walk.In@example.com']);
  assert.equal(check_(s,rows,{...offer(s,'Walk In','+8801700000048'),food:['Veg wrap','','']},'t2'),null);
  assert.equal(rows.length,1);assert.equal(rows[0][7],'Chicken sandwich');
  const t=summary_(s,rows);
  assert.equal(t.count,1);assert.equal(t.hold,0);assert.equal(t.items[0][0],1);assert.equal(t.heldItems.flat().reduce((a,b)=>a+b),0);
  assert.equal(view_(s,rows,3).orderNames[0][0][0].name,'Walk In');
  // With the setting off again, the next unknown person waits for an admin.
  change_(s,rows,0,'toggle',{rev:3});
  change_(s,rows,0,'event',{rev:4,name:'Open meetup',date:'2026-12-17',venue:'Dhaka',walkin:false});
  s.open=true;
  const held=check_(s,rows,offer(s,'Second Person','01700000049'),'t3');
  assert.deepEqual(held.slice(3,5),['Unlisted','Review']);assert.equal(held[10],'Name not found');
  assert.equal(summary_(s,rows).count,1);assert.equal(summary_(s,rows).hold,1);
});
test('Open form with a list keeps matched participants and counts everyone else as a guest',()=>{
  const s={...init(),walkin:true},rows=[row_(1,'Nadia Islam','01700000048','Participant'),row_(2,'Rafi Ahmed','','Participant')];
  assert.deepEqual(check_(s,rows,offer(s),'now').slice(3,5),['Participant','Present']);
  assert.deepEqual(check_(s,rows,offer(s,'Nadia Islam','01700000050'),'now').slice(3,5),['Guest','Present']);
  assert.deepEqual(check_(s,rows,offer(s,'Rafi Ahmed','01700000051'),'now').slice(3,5),['Participant','Present']);
  const again=check_(s,rows,offer(s,'Rafi Ahmed','01700000052'),'now');
  assert.deepEqual([again[3],again[4],again[10]],['Guest','Present','']);
  assert.equal(summary_(s,rows).count,4);assert.equal(summary_(s,rows).hold,0);assert.equal(rows.length,4);
});
test('Menu takes one to three questions of two to eight options and the form must fit it',()=>{
  const s={...initial_(),date:'2026-12-17',walkin:true},rows=[];
  const menu=m=>change_(s,rows,0,'menu',{rev:s.rev,menu:m});
  for(const bad of [[],[['Only']],[['Tea','TEA']],[['A','B'],['C','D'],['E','F'],['G','H']],[Array.from({length:9},(_,i)=>'Option '+i)],
    [['A','=B']],[['A','']],[['A','B'],'C'],'Tea'])assert.throws(()=>menu(bad));
  assert.equal(s.rev,0);
  menu([Array.from({length:8},(_,i)=>'Option '+i)]);
  menu([['Chicken biryani','Beef tehari','Vegetable khichuri']]);
  change_(s,rows,0,'toggle',{rev:s.rev});
  const person=(phone,food)=>({name:'Person '+phone.slice(-2),phone,food,rev:s.rev});
  for(const food of [['Beef tehari','',''],[],['Pizza'],[null],['Beef tehari','Water']])assert.throws(()=>check_(s,rows,person('01700000001',food),'now'),/menu/);
  assert.deepEqual(check_(s,rows,person('01700000001',['Beef tehari']),'now').slice(7,10),['Beef tehari','','']);
  assert.deepEqual(check_(s,rows,person('01700000002',['']),'now').slice(7,10),['','','']);
  const t=summary_(s,rows);
  assert.deepEqual(t.items,[[0,1,0]]);assert.equal(t.count,1);
  assert.deepEqual(view_(s,rows,0).orderNames.map(g=>g.map(x=>x.length)),[[0,1,0]]);
  assert.throws(()=>menu([['Tea','Coffee']]),/locked|Close/);
});
test('Question names are optional, checked like other text and removed when the menu is saved without them',()=>{
  const s={...initial_(),date:'2026-12-17',walkin:true},rows=[];
  const two=[['Americano','Latte'],['Americano','Cappuccino','Latte']];
  const save=p=>change_(s,rows,0,'menu',{rev:s.rev,...p});
  assert.equal(view_(s,rows,0).labels,undefined);
  for(const labels of [['Coffee 1'],['Coffee 1','Coffee 2','Coffee 3'],['Coffee','coffee'],['Coffee 1',''],['Coffee 1','=SUM(A1)'],
    ['Coffee 1',5],['Coffee 1','x'.repeat(31)],'Coffee',{0:'Coffee 1',1:'Coffee 2'}])assert.throws(()=>save({menu:two,labels}));
  // A refused save changes nothing, including the menu sent with it.
  assert.equal(s.rev,0);assert.equal(s.menu.length,3);assert.equal(s.labels,undefined);
  for(const slot of [2,3])assert.throws(()=>change_(s,rows,slot,'menu',{rev:0,menu:two,labels:['Coffee 1','Coffee 2']}),/Admin/);
  save({menu:two,labels:['  Coffee   1 ','Coffee 2']});
  assert.deepEqual(s.labels,['Coffee 1','Coffee 2']);
  // Staff with order access see the names. A door-only co-admin has no menu and no names.
  for(const slot of [0,1,3])assert.deepEqual(view_(s,rows,slot).labels,['Coffee 1','Coffee 2']);
  change_(s,rows,0,'access',{rev:s.rev,access:[{attendance:true},{orders:true}]});
  assert.equal(view_(s,rows,2).labels,undefined);assert.equal(view_(s,rows,2).menu,undefined);
  // The same option may appear under two questions. Each question counts its own.
  change_(s,rows,0,'toggle',{rev:s.rev});
  check_(s,rows,{name:'Person One',phone:'01700000001',food:['Americano','Americano'],rev:s.rev},'now');
  check_(s,rows,{name:'Person Two',phone:'01700000002',food:['Latte',''],rev:s.rev},'now');
  assert.deepEqual(summary_(s,rows).items,[[1,1],[1,0,0]]);
  // Saving the menu again without names goes back to Item 1 to 3, in a fresh event.
  const next={...initial_(),labels:['Old name','Other','Third']};
  change_(next,[],0,'menu',{rev:0,menu:two});
  assert.equal(next.labels,undefined);assert.equal(next.menu.length,2);
});
test('Skip can be shown first for chosen questions without changing what is counted',()=>{
  const s={...initial_(),date:'2026-12-17',walkin:true},rows=[];
  const two=[['Americano','Latte'],['Americano','Cappuccino','Latte']];
  const save=p=>change_(s,rows,0,'menu',{rev:s.rev,menu:two,...p});
  for(const skipFirst of [[true],[true,false,true],['yes',false],[1,0],true,'true',{0:true,1:false}])assert.throws(()=>save({skipFirst}));
  assert.equal(s.rev,0);assert.equal(s.skipFirst,undefined);
  for(const slot of [2,3])assert.throws(()=>change_(s,rows,slot,'menu',{rev:0,menu:two,skipFirst:[false,true]}),/Admin/);
  save({skipFirst:[false,false]});assert.equal(s.skipFirst,undefined);
  save({skipFirst:[false,true],labels:['Coffee 1','Coffee 2']});
  assert.deepEqual(s.skipFirst,[false,true]);assert.deepEqual(view_(s,rows,0).skipFirst,[false,true]);
  // Where Skip sits is display only. Choices, skips and totals work exactly as before.
  change_(s,rows,0,'toggle',{rev:s.rev});
  check_(s,rows,{name:'Person One',phone:'01700000001',food:['Latte',''],rev:s.rev},'now');
  check_(s,rows,{name:'Person Two',phone:'01700000002',food:['','Cappuccino'],rev:s.rev},'now');
  assert.throws(()=>check_(s,rows,{name:'Person Three',phone:'01700000003',food:['Latte','Skip'],rev:s.rev},'now'),/menu/);
  assert.deepEqual(summary_(s,rows).items,[[0,1],[0,1,0]]);assert.equal(summary_(s,rows).count,2);
  // Saving the menu again without the setting puts Skip back at the end, in a fresh event.
  const next={...initial_(),skipFirst:[true,true,true]};
  change_(next,[],0,'menu',{rev:0,menu:two});
  assert.equal(next.skipFirst,undefined);
});
test('A must-choose question offers no Skip and the server refuses an empty answer for it',()=>{
  const s={...initial_(),date:'2026-12-17',walkin:true},rows=[];
  const two=[['Americano','Latte'],['Americano','Cappuccino']];
  const save=p=>change_(s,rows,0,'menu',{rev:s.rev,menu:two,...p});
  for(const required of [[true],[true,false,true],['yes',false],[1,0],true,'true'])assert.throws(()=>save({required}));
  assert.equal(s.rev,0);assert.equal(s.required,undefined);
  for(const slot of [2,3])assert.throws(()=>change_(s,rows,slot,'menu',{rev:0,menu:two,required:[true,false]}),/Admin/);
  save({required:[false,false]});assert.equal(s.required,undefined);
  save({required:[true,false],skipFirst:[false,true],labels:['Coffee 1','Coffee 2']});
  assert.deepEqual(s.required,[true,false]);assert.deepEqual(view_(s,rows,0).required,[true,false]);
  change_(s,rows,0,'toggle',{rev:s.rev});
  const send=(phone,food)=>check_(s,rows,{name:'Person '+phone.slice(-2),phone,food,rev:s.rev},'now');
  // Coffee 1 must be chosen. Coffee 2 may still be skipped. The message names the question.
  assert.throws(()=>send('01700000001',['','Americano']),/Choose an option for Coffee 1/);
  assert.throws(()=>send('01700000001',['','']),/Choose an option for Coffee 1/);
  assert.equal(rows.length,0);
  assert.deepEqual(send('01700000001',['Latte','']).slice(7,10),['Latte','','']);
  assert.deepEqual(send('01700000002',['Americano','Cappuccino']).slice(7,10),['Americano','Cappuccino','']);
  assert.deepEqual(summary_(s,rows).items,[[1,1],[0,1]]);assert.equal(summary_(s,rows).count,2);
  // Without names the message uses the item number. Saving without the setting brings Skip back.
  const plain={...initial_(),date:'2026-12-17',walkin:true,open:true,required:[false,true,false]};
  assert.throws(()=>check_(plain,[],{name:'Someone',phone:'01700000009',food:['Chicken sandwich','',''],rev:0},'now'),/Choose an option for Item 2/);
  const next={...initial_(),required:[true,true,true]};
  change_(next,[],0,'menu',{rev:0,menu:two});
  assert.equal(next.required,undefined);
});
test('Custom short link is optional, tidied to a plain https address and shown only to staff with the QR',()=>{
  for(const blank of [undefined,null,'','   '])assert.equal(shortUrl_(blank),'');
  for(const [typed,kept] of [['tinyurl.com/sample26','https://tinyurl.com/sample26'],[' HTTP://TinyURL.com/sample26 ','https://tinyurl.com/sample26'],
    ['https://bit.ly/Abc_1-2','https://bit.ly/Abc_1-2'],['https://go.example.org/meetup','https://go.example.org/meetup']])assert.equal(shortUrl_(typed),kept);
  for(const bad of ['tinyurl.com','tinyurl.com/','https://tinyurl.com/a/b','https://tinyurl.com/sample26?x=1','https://tinyurl.com/sample26#x',
    'javascript:alert(1)','ftp://tinyurl.com/sample26','https://user@tinyurl.com/sample26','https://tinyurl.com/gr ok','https://tinyurl.com/<b>',
    'https://localhost/x','=HYPERLINK("x")',5,{},'https://tinyurl.com/'+'a'.repeat(41),'https://'+'a'.repeat(70)+'.com/x'])assert.throws(()=>shortUrl_(bad),/short link/);
  const s={...initial_()},rows=[],event={name:'Open meetup',date:'2026-12-17',venue:'Dhaka'};
  assert.throws(()=>change_(s,rows,0,'event',{rev:0,...event,shortUrl:'not a link'}),/short link/);
  assert.equal(s.rev,0);assert.equal(s.name,'Community meetup');
  for(const slot of [2,3])assert.throws(()=>change_(s,rows,slot,'event',{rev:0,...event,shortUrl:'tinyurl.com/sample26'}),/Admin/);
  change_(s,rows,0,'event',{rev:0,...event,shortUrl:'tinyurl.com/sample26'});
  assert.equal(s.shortUrl,'https://tinyurl.com/sample26');
  // Saving the event without the field keeps it. Saving it blank removes it.
  change_(s,rows,0,'event',{rev:1,...event});assert.equal(s.shortUrl,'https://tinyurl.com/sample26');
  assert.equal(view_(s,rows,0).shortUrl,'https://tinyurl.com/sample26');assert.equal(view_(s,rows,2).shortUrl,'https://tinyurl.com/sample26');
  assert.equal(view_(s,rows,3).shortUrl,undefined);
  change_(s,rows,0,'event',{rev:2,...event,shortUrl:''});assert.equal(s.shortUrl,undefined);assert.equal(view_(s,rows,0).shortUrl,undefined);
});
test('Order quantity changes need the adjust permission, move one at a time and never go below zero',()=>{
  const s={...init(),walkin:true},rows=[];
  check_(s,rows,offer(s,'Person One','01700000001'),'now');
  check_(s,rows,offer(s,'Person Two','01700000002'),'now');
  // Admins always may. By default co-admin 1 may and co-admin 2 may not.
  assert.deepEqual([0,1,2,3].map(slot=>view_(s,rows,slot).rights.adjust),[true,true,true,false]);
  const zero=view_(s,rows,0).adjust;
  assert.deepEqual(zero,[[0,0,0,0],[0,0,0,0],[0,0,0,0]]);
  assert.deepEqual(adjust_(s,rows,2,zero,{item:0,choice:0,by:1}),{item:0,choice:0,by:1,floor:-2});
  assert.throws(()=>adjust_(s,rows,3,zero,{item:0,choice:0,by:1}),/cannot change order quantities/);
  for(const bad of [{item:0,choice:0,by:2},{item:0,choice:0,by:0},{item:0,choice:0,by:'1'},{item:3,choice:0,by:1},{item:0,choice:4,by:1},
    {item:-1,choice:0,by:1},{item:'0',choice:0,by:1},{item:0,choice:0.5,by:1},{}])assert.throws(()=>adjust_(s,rows,0,zero,bad));
  // Two counted: it can come down to zero and no further. An option nobody chose cannot go below zero.
  assert.equal(adjust_(s,rows,0,[[-1,0,0,0],[0,0,0,0],[0,0,0,0]],{item:0,choice:0,by:-1}).by,-1);
  assert.throws(()=>adjust_(s,rows,0,[[-2,0,0,0],[0,0,0,0],[0,0,0,0]],{item:0,choice:0,by:-1}),/already zero/);
  assert.throws(()=>adjust_(s,rows,0,zero,{item:0,choice:1,by:-1}),/already zero/);
  assert.throws(()=>adjust_(s,rows,0,[[999,0,0,0],[0,0,0,0],[0,0,0,0]],{item:0,choice:0,by:1}),/largest change/);
  // Saved changes are placed on the current menu. Anything else is ignored.
  assert.deepEqual(adjustments_(s,[{item:0,choice:1,delta:3},{item:2,choice:3,delta:-1},{item:5,choice:0,delta:9},{item:0,choice:9,delta:9},
    {item:1,choice:1,delta:'2'},null]),[[0,3,0,0],[0,0,0,0],[0,0,0,-1]]);
  assert.deepEqual(view_(s,rows,0,[{item:0,choice:1,delta:3}]).adjust[0],[0,3,0,0]);
  // The counts of real responses are never altered by a change.
  assert.deepEqual(view_(s,rows,0,[{item:0,choice:0,delta:5}]).totals.items[0],[2,0,0,0]);
  // A co-admin gets the permission only together with order access. Without orders there is no grid at all.
  change_(s,rows,0,'toggle',{rev:s.rev});
  change_(s,rows,0,'access',{rev:s.rev,access:[{attendance:true,adjust:true},{orders:true,adjust:true}]});
  assert.deepEqual(s.access,[{attendance:true,orders:false,details:false,adjust:false},{attendance:false,orders:true,details:false,adjust:true}]);
  assert.equal(view_(s,rows,2).rights.adjust,false);assert.equal(view_(s,rows,2).adjust,undefined);
  assert.equal(view_(s,rows,3).rights.adjust,true);
  // An event saved before this permission existed gives co-admins no right to change quantities.
  const old={...init(),access:[{attendance:true,orders:true,details:true},{attendance:false,orders:true,details:true}]};
  assert.deepEqual([2,3].map(slot=>view_(old,[],slot).rights.adjust),[false,false]);
});
test('Staff with the list can flag people. Only admins remove, and a removed phone can answer again',()=>{
  const s={...init(),walkin:true},rows=[row_(1,'Nadia Islam','01700000048','Participant'),row_(2,'Rafi Ahmed','','Participant')];
  check_(s,rows,offer(s),'t1');                                   // Nadia from the list
  check_(s,rows,offer(s,'Walk In','01700000049'),'t2');           // guest 3
  check_(s,rows,offer(s,'Second Guest','01700000050'),'t3');      // guest 4
  // Flag: admins and the door co-admin may, the café account without the list may not.
  assert.equal(mark_(s,rows,2,{id:'3',on:true}),'3');
  assert.equal(view_(s,rows,2).rows.find(r=>r[0]==='3')[12],'1');assert.equal(view_(s,rows,0).rows.find(r=>r[0]==='3')[12],'1');
  assert.throws(()=>mark_(s,rows,3,{id:'3',on:true}),/disabled|cannot flag/);
  for(const bad of [{id:'9',on:true},{id:3,on:true},{id:'3',on:'yes'},{id:'3'},{}])assert.throws(()=>mark_(s,rows,0,bad));
  mark_(s,rows,0,{id:'3',on:false});assert.equal(rows.find(r=>r[0]==='3')[12],'');
  mark_(s,rows,0,{id:'1',on:true});
  // Remove: admins only, 1 to 50 distinct people who are on the list.
  for(const slot of [2,3])assert.throws(()=>remove_(s,rows,slot,['3']),/Admin/);
  for(const bad of [[],'3',['9'],['3','3'],[3],null,Array.from({length:51},(_,i)=>String(i))])assert.throws(()=>remove_(s,rows,0,bad));
  assert.throws(()=>remove_(s,rows,0,['2']),/has not checked in/);
  assert.equal(rows.length,4);assert.equal(summary_(s,rows).count,3);
  // A guest leaves the list. A person from the imported list goes back to waiting and loses the flag.
  assert.deepEqual(remove_(s,rows,1,['3','1']),[{id:'3',roster:false},{id:'1',roster:true}]);
  assert.deepEqual(rows.map(r=>r[0]),['1','2','4']);
  assert.deepEqual(rows[0],['1','Nadia Islam','01700000048','Participant','','','','','','','','','']);
  assert.equal(summary_(s,rows).count,1);assert.deepEqual(summary_(s,rows).items[0],[1,0,0,0]);
  // Both phones can answer again. The new guest gets an ID above the highest one in use.
  assert.equal(check_(s,rows,offer(s),'t4')[4],'Present');
  const again=check_(s,rows,offer(s,'Walk In','01700000049'),'t5');
  assert.equal(again[0],'5');assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
  assert.equal(summary_(s,rows).count,3);
});
test('Optional email is checked, kept as typed and never reaches a co-admin',()=>{
  for(const ok of [undefined,null,'','   '])assert.equal(email_(ok),'');
  assert.equal(email_('  Name.Surname+tag@Example.co.uk '),'Name.Surname+tag@Example.co.uk');
  for(const bad of ['plain','a@b','@example.com','a b@example.com','=cmd@example.com','+x@example.com','a@example..com','a@-example.com',
    'a@example.com,b@example.com','a@example.c',5,{},'x'.repeat(115)+'@example.com'])assert.throws(()=>email_(bad),/email/);
  const s={...init(),walkin:true},rows=[];
  assert.throws(()=>check_(s,rows,{...offer(s),email:'not-an-email'},'now'),/email/);
  assert.equal(rows.length,0);
  check_(s,rows,{...offer(s),email:'nadia@example.com'},'now');
  check_(s,rows,offer(s,'No Email','01700000049'),'now');
  assert.equal(view_(s,rows,0).rows[0][11],'nadia@example.com');assert.equal(view_(s,rows,1).rows[1][11],'');
  const door=view_(s,rows,2);
  assert.equal(door.rows[0].length,13);assert.equal(door.rows[0][11],'');assert.equal(door.rows[0][6],'•••• 0048');
  for(const slot of [2,3])assert.ok(!JSON.stringify(view_(s,rows,slot)).includes('example.com'));
  // Rows saved before the email column existed still read as eleven values plus a blank.
  assert.equal(view_(s,[rows[0].slice(0,11)],0).rows[0][11],'');
});
test('100 sequential check-ins and 100 repeated attempts count once each',()=>{
 let s=init(),rows=[];
 for(let n=0;n<100;n++)rows.push(row_(n+1,'Person '+n,'01700112'+String(n).padStart(3,'0'),'Participant'));
 for(let pass=0;pass<2;pass++)for(let r of rows){
   let p=offer(s,r[1],r[2]);if(+r[0]%2===0)p.food[1]='';
   let result=check_(s,rows,p,'now');assert.equal(!!result,pass===0)
 }
 let totals=summary_(s,rows);assert.equal(totals.count,100);assert.equal(totals.items[1][0],50);assert.equal(rows.length,100)
});
