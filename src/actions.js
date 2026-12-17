function download(filename,content,type='text/csv;charset=utf-8'){
  let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([content],{type}));link.download=filename;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}

// Only the current event link can be copied, encoded or handed to the share
// sheet. Reject staff, report and external links, including extra query fields.
function attendeeLink() {
  const url = data?.url;
  const prefix = location.origin + '/?event=';
  if (!data?.rights?.attendance || !location.origin || typeof url !== 'string'
      || !url.startsWith(prefix) || !/^[a-f0-9]{48}$/.test(url.slice(prefix.length))) {
    throw Error('The attendee link is unavailable. Refresh the dashboard and try again.');
  }
  return url;
}

// The short address for typing at the venue. It is shown only when it points at this
// site's own /j/ path with an eight-character code, never anything else.
function shortLink() {
  const url = data?.short;
  const prefix = location.origin + '/j/';
  if (!data?.rights?.attendance || !location.origin || typeof url !== 'string'
      || !url.startsWith(prefix) || !/^[a-f0-9]{8}$/.test(url.slice(prefix.length))) return '';
  return url;
}

// The organizer's own short link, for example tinyurl.com/name. Shown only when it has the
// same plain shape the server accepts.
function customShort() {
  const url = data?.shortUrl;
  return data?.rights?.attendance && typeof url === 'string' && url.length <= 80 && SHORT_URL.test(url) ? url : '';
}

function canShareLink(url) {
  try {
    return typeof navigator.share === 'function' &&
      (typeof navigator.canShare !== 'function' || navigator.canShare({url}));
  } catch { return false; }
}

function qr() {
  const url = attendeeLink();
  const share = canShareLink(url), short = customShort() || shortLink();
  const note = siteNotice() || '<p class="link-type">Live attendee link · Share only at the venue.</p>';
  dialog('Event check-in', `<div class="center qr-panel">
    <h3>${esc(data.name)}</h3>
    ${note}
    <div class="code" role="img" aria-label="Event check-in QR code">${qrsvg(url)}</div>
    <p>${data.open?'Check-in is open.':'Check-in is closed. Open it before guests arrive.'}</p>
    ${short ? `<div class="short-link"><span>Short link to type or paste</span><b>${esc(short.replace(/^https?:\/\//,''))}</b></div>` : ''}
    <div class="qr-actions">
      ${share ? btn('share','Share attendee link','share','primary') : ''}
      ${short ? btn('copyshort','Copy short link','copy',share?'':'primary') : ''}
      ${btn('copy',short?'Copy full link':'Copy link','copy',share||short?'':'primary')}
      ${btn('saveqr','Save QR','download')}
    </div>
  </div>`);
}

async function shareAttendeeLink() {
  const url = attendeeLink();
  if (!canShareLink(url)) return notice('Sharing is unavailable. Tap Copy link instead.',true);
  try {
    // Keep this call in the tap handler so mobile browsers see a user gesture.
    await navigator.share({url});
  } catch (err) {
    if (err?.name !== 'AbortError') notice('Sharing is unavailable. Tap Copy link instead.',true);
  }
}

async function copyAttendeeLink(useShort = false) {
  const url = useShort ? (customShort() || shortLink()) : attendeeLink();
  if (!url) throw Error('The short link is unavailable. Refresh the dashboard and try again.');
  try {
    await navigator.clipboard.writeText(url);
    notice(useShort ? 'Short link copied' : 'Attendee link copied');
  } catch {
    dialog('Copy attendee link', `<div class="stack">
      ${siteNotice()}
      <label>Attendee link<textarea id="manualCopy" rows="4" readonly>${esc(url)}</textarea></label>
      <p>Select Copy on your device. If needed, press and hold the link first.</p>
      ${btn('qr','Back to QR','qr')}
    </div>`);
    const field=$('manualCopy');
    field.focus();
    field.select();
  }
}

function attendee(d) {
  formData=d;
  closeDialog();
  // An open form asks for the attendee's own details. A list-based event matches the registration name.
  const open=d.walkin===true, one=d.menu.length===1, named=Array.isArray(d.labels);
  const mustAny=d.menu.some((_,i)=>d.required?.[i]===true), canSkip=d.menu.some((_,i)=>d.required?.[i]!==true);
  app.innerHTML = `<main class="solo">${brand}${siteNotice(d.open&&!open)}
    <div class="panel stack">
      <div class="intro-block"><h1>${esc(d.name)}</h1><div class="meta">${dateLabel(d.date)} · ${esc(d.venue)}</div></div>
      ${!d.open?(open?'<h2>This form is closed</h2><p>Please contact the event organizer.</p>':
        '<h2>Check-in is closed</h2><p>Please speak to the event team at the door.</p>')+btn('retry','Refresh','refresh'):`
        <form id="check" class="stack">
          ${input('name',open?'Full name *':'Full name used for registration *','','text',90, practiceSite?'autocomplete="off"':'autocomplete="name"')}
          ${input('phone','Mobile number *','','tel',25, practiceSite?'autocomplete="off" placeholder="01XXXXXXXXX"':'autocomplete="tel" placeholder="01XXXXXXXXX"')}
          <p>Use a Bangladesh mobile number. The team uses your name and phone to check attendance and prevent duplicate orders.</p>
          <label>Email · optional<input name="email" maxlength="120" type="email" inputmode="email" autocapitalize="off" spellcheck="false" ${practiceSite?'autocomplete="off"':'autocomplete="email"'} placeholder="name@example.com"></label>
          <div class="intro-block"><h2>${named?'Your order':one?'Food choice':'Food choices'}</h2><p>${
            !canSkip ? (one?'Pick one option.':'Pick one option for each.') :
            mustAny ? 'Pick one option for each. You can skip where Skip is offered.' :
            one?'Pick one option or skip.':named?'Pick one option for each, or skip.':'Pick up to one option per item.'}</p></div>
          ${d.menu.map((g,i)=>{
            // A must-choose question lists only its options and the browser asks for one of them.
            const must=d.required?.[i]===true, first=!must&&d.skipFirst?.[i]===true;
            return `<fieldset><legend>${named?esc(itemLabel(d,i)):one?'Your choice':'Item '+(i+1)}${must?' *':''}</legend>
            <div class="choices${first?' skip-first':must?' no-skip':''}">${(must?g:first?['',...g]:[...g,'']).map(v=>`
              <label><input type="radio" name="i${i}" value="${esc(v)}" ${must?'required':!v?'checked':''}>${esc(v||(one||named?'Skip':'Skip this item'))}</label>
            `).join('')}</div>
          </fieldset>`}).join('')}
          <button class="primary">${open?'Submit':'Submit check-in'}</button>
        </form>`}
    </div></main>`;
}

async function openForm() {
  try { attendee(await call('form',{token})); }
  catch(e) {
    app.innerHTML = `<main class="solo">${brand}${siteNotice()}
      <div class="panel stack"><h1>Check-in unavailable</h1><p>Scan the current QR or ask the host.</p>${btn('retry','Try again','refresh')}</div>
    </main>`;
    throw e;
  }
}

function receipt() {
  app.innerHTML = `<main class="solo">${brand}${siteNotice()}
    <div class="panel stack center">
      <span class="sym">${ic('tick')}</span>
      <h1>Submission received</h1>
      <p>${practiceSite?'This is a practice submission. Each sample phone counts once.':
        formData?.walkin===true?'Your response is saved. Each phone number counts once. For corrections, contact the event organizer.':
        'Show your registration confirmation to the host. Each phone counts once. For corrections, ask at the desk.'}</p>
    </div>
  </main>`;
  window.scrollTo(0,0);
}

async function freshReport() {
  const latest=await call('read',{});
  if(latest.eventId!==data.eventId || latest.rights.slot!==data.rights.slot) {
    data=latest;
    resetFilters();
    render();
    throw Error('The event or staff account changed. Check the dashboard and retry.');
  }
  if(page!=='Event setup'){data=latest;render();}
  return latest;
}

async function excelReport() {
  const latest=await freshReport();
  if(!latest.rights.admin) throw Error('Admin access required.');
  download('CasualQR-'+(latest.date||'report')+'.xlsx',eventWorkbook(latest),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

async function orderCsv() {
  const latest=await freshReport();
  if(!latest.rights.orders) throw Error('Orders access required.');
  download('CasualQR-cafe.csv',csvText([['Item','Choice','Quantity'],
    // Quantity is what to order: the counted responses plus any change made by staff.
    ...latest.menu.flatMap((g,i)=>g.map((v,k)=>[latest.labels?.[i]||i+1,v,orderFinal(latest,i,k)]))
  ]));
}

// A checkbox posts "on" or nothing. The server expects a boolean.
function eventFields(v) {
  return {name:v.name,date:v.date,venue:v.venue,walkin:v.walkin==='on',shortUrl:v.shortUrl||''};
}

function startNewEvent() {
  dialog('Start new event',`<form class="stack" id="new">
    <p>This archives ${esc(data.name)} and creates a new QR and empty list. Staff permissions carry over. Download your current Excel report before continuing.</p>
    ${eventInputs({walkin:data.walkin})}
    <p>A custom short link made elsewhere points at the old event. Leave it blank unless you have made a new one.</p>
    <label class="check"><input type="checkbox" required>I am ready to archive the current event.</label>
    <button class="primary">Archive and start event</button>
  </form>`);
}

function reportConfirm() {
  dialog('Connect Google Sheets',`<div class="stack">
    <p>Use the setup guide in the reporting folder to connect a private sheet. Anyone with this token can read this event's personal data.</p>
    <p class="warning">Generating a new token replaces the previous one. Update existing connections to keep reports working.</p>
    ${btn('issue','Generate read-only token','shield','primary')}
  </div>`);
}

async function reportIssue() {
  const result=await call('report',revision());
  dialog('Google Sheets connection',`<div class="stack">
    <p>Copy both values into the private reporting setup now. You cannot view this token again.</p>
    <label>Report URL<textarea id="urlValue" readonly>${esc(result.url)}</textarea></label>
    ${btn('copyField:urlValue','Copy URL','copy')}
    <label>Read-only token<textarea id="tokenValue" readonly>${esc(result.token)}</textarea></label>
    ${btn('copyField:tokenValue','Copy token','copy')}
    <p>Keep the token out of public links, source files and spreadsheets.</p>
  </div>`);
}

async function copyField(id) {
  const field=$(id);
  try {await navigator.clipboard.writeText(field.value);notice('Copied');}
  catch {field.focus();field.select();notice('Select Copy on your device.');}
}

document.addEventListener('input',e=>{
  if(e.target.id==='search'){search=e.target.value;offset=0;records();}
});

document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='status'){statusFilter=t.value;offset=0;records();}
  // Ticking people on the attendance list, one by one or the whole page shown.
  if(t.dataset?.pick){t.checked?picked.add(t.dataset.pick):picked.delete(t.dataset.pick);records();}
  if(t.id==='pickPage'){for(const id of pageIds)t.checked?picked.add(id):picked.delete(id);records();}
  if(t.id==='file')job(()=>previewImport(t.files[0]));
  if(t.closest('#mapList'))job(()=>updateMapping(t));
  if(t.form?.getAttribute('id')==='access'&&t.name.startsWith('orders')){
    // Names and quantity changes both depend on order access.
    for(const key of ['details','adjust']){
      const box=t.form.elements.namedItem(key+t.name.slice(-1));
      box.disabled=!t.checked;
      if(!t.checked)box.checked=false;
    }
  }
});

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');
  if(!b)return;
  const [action,...args]=b.dataset.a.split(':');
  const id=args.join(':');
  job(async()=>{
    switch(action){
      case 'nav': page=id;render();window.scrollTo(0,0);break;
      case 'tab': tab=id;offset=0;attendance();break;
      case 'next': offset+=limit;records();$('records').scrollIntoView();break;
      case 'prev': offset=Math.max(0,offset-limit);records();$('records').scrollIntoView();break;
      case 'read': await sync('read',{},'Dashboard refreshed');break;
      case 'logout': await call('logout',{});login();break;
      case 'close': closeDialog();break;
      case 'approve': case 'detail': details(id);break;
      case 'yes': await sync('approve',{id},'Guest approved. Orders updated.');break;
      case 'qr': qr();break;
      case 'toggle': await sync('toggle');break;
      case 'share': await shareAttendeeLink();break;
      case 'copy': await copyAttendeeLink();break;
      case 'copyshort': await copyAttendeeLink(true);break;
      case 'saveqr': download('CasualQR-qr.svg',qrsvg(attendeeLink()),'image/svg+xml');break;
      case 'import': importer();break;
      case 'ordercsv': await orderCsv();break;
      case 'excel': await excelReport();break;
      case 'names': orderDetails(id);break;
      case 'adj': {
        const [item,choice,direction]=id.split('-');
        await sync('adjust',{item:Number(item),choice:Number(choice),by:direction==='up'?1:-1});
        break;
      }
      case 'print': printOrders();break;
      case 'mark': {
        const person=data.rows.find(r=>r[0]===id);
        await sync('mark',{id,on:person?.[12]!=='1'});
        break;
      }
      case 'removepicked': removeConfirm();break;
      case 'removeone': picked.clear();picked.add(id);removeConfirm();break;
      case 'yesremove': {
        const ids=[...picked];
        await sync('remove',{ids},ids.length+(ids.length===1?' person':' people')+' removed. Totals updated.');
        picked.clear();
        if(page==='Attendance')records();
        break;
      }
      case 'new': startNewEvent();break;
      case 'report': reportConfirm();break;
      case 'issue': await reportIssue();break;
      case 'copyField': await copyField(id);break;
      case 'retry': await openForm();break;
    }
  });
});

document.addEventListener('submit',e=>{
  e.preventDefault();
  const f=e.target, v=Object.fromEntries(new FormData(f));
  // Read the attribute. In a browser, form.id returns a field named "id" when the form has
  // one, as the sign-in form does, so the property would never equal "login".
  const kind=f.getAttribute('id');
  job(async()=>{
    switch(kind){
      case 'login': await sync('login',{id:v.id.trim(),password:v.password});break;
      case 'event': await sync('event',eventFields(v),'Event saved');break;
      case 'new': await sync('new',eventFields(v),v.walkin?'New event created. Confirm the menu, then open check-in.':'New event created. Confirm the menu and import the approved list.');break;
      case 'menu': await sync('menu',menuFromForm(v),'Menu saved');break;
      case 'access':
        await sync('access',{access:[0,1].map(i=>({
          orders:!!v['orders'+i],attendance:!!v['attendance'+i],details:!!v['orders'+i]&&!!v['details'+i],
          adjust:!!v['orders'+i]&&!!v['adjust'+i]
        }))},'Permissions saved');
        break;
      case 'import': {
        const planned = selectedRoster();
        if(!planned || !planned.list.length) throw Error('Review the roster first.');
        await sync('import',planned,planned.list.length+' participants imported.');
        break;
      }
      case 'check':
        await call('check',{token,name:v.name,phone:v.phone,email:v.email||'',food:formData.menu.map((_,i)=>v['i'+i]||''),rev:formData.rev});
        receipt();
        break;
    }
  });
});
