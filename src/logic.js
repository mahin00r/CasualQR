import {InputFailure,need_,clean_,phone_,email_,shortUrl_} from './validation.js';

// Retain only the selected fields on approved rows. Stable IDs refer to
// positions in this list, even after a guest is approved or records are sorted.
function sourceFields_(source,length){
  if(source==null)return null;
  const text=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
  need_(text(source.sheet,60)&&Array.isArray(source.columns)&&source.columns.length>=1&&source.columns.length<=12&&
    source.columns.every(v=>text(v,100)&&v.trim()),'Check the selected registration columns.');
  need_(Array.isArray(source.rows)&&source.rows.length===length,'The roster preview is out of date.');
  let last=0;
  const rows=source.rows.map(values=>{
    need_(Array.isArray(values)&&values.length===source.columns.length+1&&Number.isSafeInteger(values[0])&&
      values[0]>last&&values[0]<=5000&&values.slice(1).every(v=>text(v,256)),'Invalid source row. Review the file.');
    last=values[0];return values;
  });
  return {sheet:source.sheet,columns:source.columns,rows};
}
function initial_(){
  return {name:'Community meetup',date:'',venue:'Dhaka',open:false,menu:[["Chicken sandwich","Veg sandwich","Chicken roll","Veg wrap"],["Iced latte","Americano","Lemonade","Water"],["Brownie","Cookie","Banana bread","Fruit cup"]],
    access:[{attendance:true,orders:true,details:true,adjust:true},{attendance:false,orders:true,details:true,adjust:false}],walkin:false,rev:0}
}
// Index 11 holds the optional email. It is returned to admins only. Index 12 is the staff
// flag, '1' when set.
function row_(id,name,reg,kind){
  return [String(id),name,reg,kind,'','','','','','','','','']
}
// Any staff member with the attendance list can flag or unflag one person.
function mark_(s,rows,slot,p){
  need_(permissions_(s,slot).attendance,'This account cannot flag people.');
  need_(typeof p.id==='string'&&rows.some(r=>r[0]===p.id),'Refresh the list. This person is no longer on it.');
  need_(typeof p.on==='boolean','Choose flag or unflag.');
  rows.find(r=>r[0]===p.id)[12]=p.on?'1':'';
  return p.id
}
// Admins remove chosen responses. A walk-in or guest leaves the list. A person from the imported
// list keeps their place and goes back to waiting, so the roster and its row numbers stay intact.
function remove_(s,rows,slot,ids){
  need_(permissions_(s,slot).admin,'Admin access required.');
  need_(Array.isArray(ids)&&ids.length>=1&&ids.length<=50&&ids.every(id=>typeof id==='string')&&new Set(ids).size===ids.length,
    'Select 1 to 50 people to remove.');
  const targets=ids.map(id=>{
    const r=rows.find(x=>x[0]===id);
    need_(r,'Refresh the list. Someone selected is no longer on it.');
    need_(r[3]!=='Participant'||r[4],'A person from the imported list who has not checked in cannot be removed. Import a corrected list instead.');
    return {id,roster:r[3]==='Participant'}
  });
  for(const t of targets){
    const i=rows.findIndex(r=>r[0]===t.id);
    if(t.roster)rows[i].splice(4,9,'','','','','','','','','');else rows.splice(i,1);
  }
  return targets
}
// An open form (walkin) needs no approved list. Everyone who submits counts at once.
// A list-based event keeps unmatched people on hold until an admin approves them.
function arrival_(state,matched,reason){
  return matched?['Participant','Present','']:state.walkin===true?['Guest','Present','']:['Unlisted','Review',reason]
}
function check_(state,rows,p,time){
  need_(state.open,'Check-in is closed. Please ask the host.');
  let name=clean_(p.name,90),phone=phone_(p.phone),email=email_(p.email);
  need_(p.rev===state.rev,'The event has changed. Reopen the link to see the current choices.');
  const groups=state.menu.length;
  need_(Array.isArray(p.food)&&p.food.length===groups&&p.food.every((v,i)=>v===''||(typeof v==='string'&&state.menu[i].includes(v))),'Choose from the event menu.');
  // A question marked as required has no Skip. Everyone must pick one of its options.
  const missing=state.required?p.food.findIndex((v,i)=>state.required[i]===true&&v===''):-1;
  need_(missing<0,'Choose an option for '+(state.labels?.[missing]||'Item '+(missing+1))+'.');
  // Three item columns are stored. Questions the event does not use stay blank.
  const food=[0,1,2].map(i=>i<groups?p.food[i]:'');
  // One confirmed submission per phone. A retry cannot overwrite an existing meal.
  if(rows.some(r=>r[6]===phone))return null;
  let candidates=rows.filter(r=>r[3]==='Participant'&&r[1].toLowerCase()===name.toLowerCase());
  let exact=candidates.filter(r=>r[2]===phone);
  let match=exact.length===1?exact[0]:candidates.length===1&&!candidates[0][2]?candidates[0]:null;
  let reason=!candidates.length?'Name not found':candidates.length>1?'Ambiguous name':'Phone mismatch';
  if(match&&match[4]){match=null;reason='Already present'}
  need_(match||rows.length<500,'The list is full. Please see the host.');
  const [kind,status,flag]=arrival_(state,!!match,reason);
  // The next ID follows the highest one in use, so it stays unique after someone is removed.
  let r=match||row_(rows.reduce((top,x)=>Math.max(top,Number(x[0])||0),0)+1,name,'',kind);
  if(!match)rows.push(r);
  r.splice(4,8,status,time,phone,...food,flag,email);
  return r
}
function permissions_(s,slot){
  need_(Number.isInteger(slot)&&slot>=0&&slot<4,'Staff access denied.');
  const admin=slot<2;
  let a=admin?{attendance:true,orders:true,details:true,adjust:true}:s.access[slot-2];
  need_(a.attendance||a.orders,'This account is disabled.');
  // adjust lets a co-admin change the final quantity to order. It needs order access.
  return {admin,slot,attendance:a.attendance,orders:a.orders,details:a.orders&&a.details===true,adjust:a.orders===true&&a.adjust===true}
}
// Staff corrections to the quantity to order, one whole number per menu option. Anything
// that does not belong to the current menu is ignored.
function adjustments_(s,list){
  const grid=s.menu.map(group=>group.map(()=>0));
  for(const entry of Array.isArray(list)?list:[]){
    const {item,choice,delta}=entry||{};
    if(Number.isInteger(delta)&&grid[item]?.[choice]!==undefined)grid[item][choice]=delta;
  }
  return grid
}
// One tap changes one option by one. The final quantity never goes below zero.
function adjust_(s,rows,slot,grid,p){
  need_(permissions_(s,slot).adjust,'This account cannot change order quantities.');
  need_(Number.isInteger(p.item)&&Number.isInteger(p.choice)&&grid[p.item]?.[p.choice]!==undefined,'Choose an option from the menu.');
  need_(p.by===1||p.by===-1,'Change the quantity by one at a time.');
  const counted=summary_(s,rows).items[p.item][p.choice],next=grid[p.item][p.choice]+p.by;
  need_(counted+next>=0,'The quantity is already zero.');
  need_(next>=-999&&next<=999,'That is the largest change for one option.');
  return {item:p.item,choice:p.choice,by:p.by,floor:-Math.min(counted,999)}
}
function summary_(s,rows){
  let good=rows.filter(r=>r[4]==='Present'&&r[3]!=='Unlisted');
  return {count:good.filter(r=>r.slice(7,10).some(Boolean)).length,hold:rows.filter(r=>r[3]==='Unlisted'&&r.slice(7,10).some(Boolean)).length,
    heldItems:s.menu.map((group,i)=>group.map(choice=>rows.filter(r=>r[3]==='Unlisted'&&r[7+i]===choice).length)),
    items:s.menu.map((group,i)=>group.map(choice=>good.filter(r=>r[7+i]===choice).length))}
}
function view_(s,rows,slot,adjustments){
  let rights=permissions_(s,slot);
  const {name,venue,date,open,menu,rev}=s;
  const result={name,venue,date,open,rev,rights,walkin:s.walkin===true};
  if(rights.orders){
    result.totals=summary_(s,rows);result.menu=menu;
    result.adjust=adjustments_(s,adjustments);
    if(s.labels)result.labels=s.labels;
    if(s.skipFirst)result.skipFirst=s.skipFirst;
    if(s.required)result.required=s.required
  }
  // Staff who can show the QR also see the organizer's own short link, if one is set.
  if(rights.attendance&&s.shortUrl)result.shortUrl=s.shortUrl;
  if(rights.details)result.orderNames=s.menu.map((g,i)=>g.map(opt=>rows
    .filter(r=>r[4]==='Present'&&r[3]!=='Unlisted'&&r[7+i]===opt)
    .map(r=>({id:r[0],name:r[1],kind:r[3]}))));
  if(rights.admin){result.access=s.access;if(s.source)result.source=s.source;}
  if(rights.attendance)result.rows=rows.map(r=>{
    let copy=r.slice(0,13);
    while(copy.length<13)copy.push('');
    // Co-admins never receive the optional email or a complete phone number. They do see the flag.
    if(!rights.admin){copy[11]='';for(let k of [2,6])if(copy[k])copy[k]='•••• '+copy[k].slice(-4)}
    if(!rights.details)copy.splice(7,3,'','','');
    return copy
  });
  return result
}
function change_(s,rows,slot,action,p){
  need_(permissions_(s,slot).admin,'Admin access required.');
  need_(p.rev===s.rev,'Settings changed. Refresh before saving.');
  if(action==='approve'){
    let r=rows.find(x=>x[0]===p.id&&x[3]==='Unlisted');
    need_(r,'Refresh the list. This entry has already changed.');
    r[3]='Guest';r[4]='Present';r[10]='';
    return r
  }
  if(action==='event'){
    need_(typeof p.date==='string','Choose a date.');
    let name=clean_(p.name,80),venue=clean_(p.venue,100);
    need_(/^\d{4}-\d\d-\d\d$/.test(p.date)&&!isNaN(Date.parse(p.date))&&new Date(p.date).toISOString().slice(0,10)===p.date,'Choose a valid event date.');
    need_(!s.open,'Close check-in before editing event details.');
    need_(p.walkin===undefined||typeof p.walkin==='boolean','Choose the open form setting again.');
    const custom=p.shortUrl===undefined?undefined:shortUrl_(p.shortUrl);
    Object.assign(s,{name,venue,date:p.date});
    if(p.walkin!==undefined)s.walkin=p.walkin;
    if(custom)s.shortUrl=custom;else if(custom==='')delete s.shortUrl
  }else if(action==='menu'){
    need_(!s.open,'Close check-in before editing the menu.');
    need_(!rows.some(r=>r[4]),'Menu locked after the first submission to preserve existing orders.');
    need_(Array.isArray(p.menu)&&p.menu.length>=1&&p.menu.length<=3,'Use one to three food questions.');
    const menu=p.menu.map(group=>{
      need_(Array.isArray(group)&&group.length>=2&&group.length<=8,'Give each food question two to eight options.');
      let opts=group.map(v=>clean_(v,45));
      need_(new Set(opts.map(x=>x.toLowerCase())).size===opts.length,'Options in an item must be different.');
      return opts
    });
    // Optional names such as Main dish or Coffee 1. Without them the questions show as Item 1 to 3.
    let labels=null;
    if(p.labels!=null){
      need_(Array.isArray(p.labels)&&p.labels.length===menu.length,'Name every food question or leave all names empty.');
      labels=p.labels.map(v=>clean_(v,30));
      need_(new Set(labels.map(x=>x.toLowerCase())).size===labels.length,'Question names must be different.');
    }
    // Skip is normally the last choice. A question can show it first instead, for example
    // a second coffee that most people decline.
    let skipFirst=null;
    if(p.skipFirst!=null){
      need_(Array.isArray(p.skipFirst)&&p.skipFirst.length===menu.length&&p.skipFirst.every(v=>typeof v==='boolean'),
        'Choose where Skip appears for every food question.');
      if(p.skipFirst.some(Boolean))skipFirst=p.skipFirst.slice();
    }
    // A required question offers no Skip at all.
    let required=null;
    if(p.required!=null){
      need_(Array.isArray(p.required)&&p.required.length===menu.length&&p.required.every(v=>typeof v==='boolean'),
        'Choose for every food question whether people must pick an option.');
      if(p.required.some(Boolean))required=p.required.slice();
    }
    s.menu=menu;
    if(labels)s.labels=labels;else delete s.labels;
    if(skipFirst)s.skipFirst=skipFirst;else delete s.skipFirst;
    if(required)s.required=required;else delete s.required
  }else if(action==='access'){
    need_(Array.isArray(p.access)&&p.access.length===2,'Two co-admin settings required.');
    s.access=p.access.map(a=>({attendance:a.attendance===true,orders:a.orders===true,details:a.orders===true&&a.details===true,
      adjust:a.orders===true&&a.adjust===true}));
    return null
  }else if(action==='import'){
    need_(!s.open&&!rows.some(r=>r[4]),'Close check-in first. The roster locks after the first submission.');
    need_(Array.isArray(p.list)&&p.list.length>0&&p.list.length<=300,'Select 1 to 300 approved people.');
    let seen=new Set();
    let incoming=p.list.map((v,i)=>{
      let phone=v.phone?phone_(v.phone):'';
      need_(!phone||!seen.has(phone),'Duplicate registration phone on approved row '+(i+1)+'. Use one phone per attendee.');
      if(phone)seen.add(phone);
      return row_(i+1,clean_(v.name,90),phone,'Participant')
    });
    const source=sourceFields_(p.source,incoming.length);
    if(source)s.source=source;else delete s.source;
    rows.splice(0,rows.length,...incoming)
  }else if(action==='toggle'){
    if(!s.open){
      if(s.walkin===true)need_(s.date,'Set the event date first.');
      else need_(s.date&&rows.some(r=>r[3]==='Participant'),'Set the date and import an approved list first, or turn on the open form.');
    }
    s.open=!s.open
  }else throw new InputFailure('Unknown action.');
  s.rev++;
  return null
}

export {initial_,check_,view_,change_,permissions_,summary_,arrival_,adjustments_,adjust_,mark_,remove_,need_,InputFailure,phone_,email_,shortUrl_,row_};
