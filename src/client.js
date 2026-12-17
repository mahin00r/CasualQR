const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={
people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 4a4 4 0 0 1 0 7 M17 14q5 1 5 6',
meal:'M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 21V3q-5 3-5 11h5',
qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v3M14 21h3M21 21h-1v-1',
menu:'M4 5h5m4 0h7M4 12h10m4 0h2M4 19h3m4 0h9M9 3v4m5 3v4M7 17v4',
cal:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M3 10h18M8 3v4m8-4v4',
shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM9 12l2 2 4-4',
user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
plus:'M15 21a7 6 0 0 0-14 0M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M19 8v8m-4-4h8',
alert:'M10 4Q12 1 14 4L22 19Q23 21 20 21H4Q1 21 2 19ZM12 10v4M12 17v.2',
tick:'M5 12l5 5L20 7',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
download:'M12 3v12M7 10l5 5 5-5M3 16v3q0 2 2 2h14q2 0 2-2v-3',
upload:'M12 15V3m-5 5 5-5 5 5M3 16v3q0 2 2 2h14q2 0 2-2v-3',
phone:'M6 4q0-2 2-2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2ZM11 18h2',
refresh:'M21 4v6h-6M3 20v-6h6M5 8a9 9 0 0 1 16 2M3 14a9 9 0 0 0 16 2',
x:'M6 6l12 12M6 18L18 6',pin:'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
share:'M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3',
copy:'M9 9h12v12H9zM5 15H3V3h12v2',
clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
flag:'M5 21V4h12l-2 4 2 4H5',
exit:'M10 3H4v18h6M9 12h12m-5-5 5 5-5 5'
};
const ic=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';
const brand = '<div class="brand"><span>' + ic('qr') + '</span>CasualQR</div>';
const staffIds = ['1001','1002','2001','2002'];
const who = ['Admin 1','Admin 2','Co-admin 1','Co-admin 2'];
const app = $('app'), modal = $('modal');
const token = new URLSearchParams(location.search).get('event');
let data = null, page = 'Attendance', tab = 'All', search = '', statusFilter = '', offset = 0;
let formData, busy = false, timer;
const limit = 10;
// Attendance and Orders re-read the server on this interval while the tab is visible.
const LIVE_MS = 20000;
let liveBusy = false, dataSeq = 0;
// People an admin has ticked on the attendance list, and the tickable IDs on the page shown.
const picked = new Set();
let pageIds = [];

// Identify the temporary practice host from the browser, never from URL parameters.
const siteHost = (location.hostname || '').toLowerCase().replace(/\.$/,'');
const practiceSite = siteHost.endsWith('.trycloudflare.com');
const localSite = ['localhost','[::1]','::1','0.0.0.0'].includes(siteHost)
  || siteHost.endsWith('.localhost') || /^127(?:\.\d{1,3}){3}$/.test(siteHost);

function siteNotice(showSample = false) {
  if (practiceSite) return `<div class="site-notice" role="note">
    ${ic('alert')}<div><strong>Practice only · use fictional data</strong>
    ${showSample ? '<p>Try <b>Nadia Islam</b> with <b>01700000048</b> once. Other testers should use a different approved entry from sample-registration.xlsx.</p>' :
      '<p>This temporary demo ends when the host stops it.</p>'}</div>
  </div>`;
  if (localSite) return `<div class="site-notice local" role="note">
    ${ic('alert')}<div><strong>Local preview · this device only</strong>
      <p>Other phones cannot open this QR. Run npm run share in a private terminal for a separate practice link.</p>
    </div>
  </div>`;
  return '';
}

function btn(action, label, icon = '', cl = '') {
  return `<button type="button" class="${cl}" data-a="${esc(action)}">${icon ? ic(icon) : ''}${label}</button>`;
}

function input(key, label, value = '', type = 'text', size = 80, attrs = '') {
  return `<label>${label}<input required name="${key}" maxlength="${size}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
}

const dateLabel = d => d ? new Date(d+'T12:00:00').toLocaleDateString('en-GB', {
  day:'numeric',month:'short',year:'numeric'
}) : 'Date to set';

function notice(msg, bad = false) {
  const t = $('toast');
  (modal.open ? modal : document.body).append(t);
  t.textContent = msg;
  t.className = bad ? 'error' : 'ok';
  t.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => t.hidden=true, 5000);
}

function closeDialog() {
  if (!modal.open) return;
  modal.close();
  if (modal.contains($('toast'))) document.body.append($('toast'));
  modal.replaceChildren();
  clearImport();
}
modal.addEventListener('cancel', e => {
  e.preventDefault();
  if (!busy) closeDialog();
});

function dialog(title, html) {
  document.body.append($('toast'));
  $('toast').hidden = true;
  modal.innerHTML = `<div class="line"><h2 id="dialogTitle">${esc(title)}</h2>
    <button type="button" class="icon close" aria-label="Close" data-a="close">${ic('x')}</button></div>${html}`;
  modal.setAttribute('aria-labelledby','dialogTitle');
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}

function resetFilters() {
  picked.clear();
  search = statusFilter = '';
  tab = 'All';
  offset = 0;
}

function login() {
  data = null;
  page = 'Attendance';
  resetFilters();
  closeDialog();
  app.innerHTML = `<main class="solo login">${brand}${siteNotice()}
    <form id="login" class="panel stack">
      <div class="intro-block"><h1>Staff sign-in</h1><p>Attending an event? Scan the QR code at the venue.</p></div>
      ${input('id','Staff ID','','text',4,'inputmode="numeric" pattern="[0-9]{4}" title="Enter your four-digit staff ID" autocomplete="username"')}
      ${input('password','Password','','password',256,'autocomplete="current-password"')}
      <button class="primary">Open dashboard</button>
    </form><p class="meta center">CasualQR ${esc(BUILD_VERSION)}</p></main>`;
}

async function job(f) {
  if (busy) return;
  busy = true;
  document.body.classList.add('busy');
  try { await f(); }
  catch (e) {
    if (e.status === 401 && token === null && data) login();
    notice(e.message || 'Please try again.', true);
  } finally {
    busy = false;
    document.body.classList.remove('busy');
  }
}

const revision = () => ({rev:data.rev, eventId:data.eventId});
// A food question shows its own name when the event has names, otherwise Item 1 to 3.
const itemLabel = (d,i) => d?.labels?.[i] || 'Item '+(i+1);
async function sync(action = 'read', params = {}, msg = '') {
  const next = await call(action, ['read','login'].includes(action) ? params : {...params,...revision()});
  if (data && data.eventId !== next.eventId) resetFilters();
  data = next;
  dataSeq++;
  closeDialog();
  render();
  if (msg) notice(msg);
}

// The live refresh never interrupts typing, an open dialog or another request.
function liveReady() {
  if (token !== null || !data || busy || liveBusy || modal.open || document.hidden) return false;
  if (!['Attendance','Orders'].includes(page)) return false;
  return !['search','status'].includes(document.activeElement?.id);
}
async function liveRefresh() {
  if (!liveReady()) return;
  const seq = dataSeq;
  liveBusy = true;
  try {
    const next = await call('read',{});
    liveBusy = false;
    // Discard this answer if the user acted while it was on its way.
    if (seq !== dataSeq || !liveReady()) return;
    if (data.eventId !== next.eventId) resetFilters();
    data = next;
    dataSeq++;
    render();
  } catch (e) {
    // A dropped connection keeps the last numbers on screen. The next tick retries.
    if (e.status === 401 && token === null && data) { login(); notice(e.message, true); }
  } finally {
    liveBusy = false;
  }
}

function render() {
  const r = data.rights;
  const nav = [
    ['Attendance','people',r.attendance,'Attendance'],
    ['Orders','meal',r.orders,'Orders'],
    ['Event setup','cal',r.admin,'Setup'],
    ['Food menu','menu',r.admin,'Menu'],
    ['Team access','shield',r.admin,'Team']
  ].filter(item=>item[2]);
  if (!nav.some(n=>n[0]===page)) page = nav[0][0];
  const last = new Date(data.generatedAt);
  const live = ['Attendance','Orders'].includes(page) ? ' · refreshes every '+(LIVE_MS/1000)+' seconds' : '';
  const time = Number.isNaN(last.getTime()) ? '' : `Updated ${last.toLocaleTimeString('en-GB',{timeZone:'Asia/Dhaka', hour:'2-digit',minute:'2-digit',second:'2-digit'})} Dhaka${live}`;
  app.innerHTML = `<div class="layout">
    <aside>${brand}
      <nav aria-label="Dashboard">
        ${nav.map(([n,i,,short],j)=>`
          ${j===0 ? '<small>EVENT DESK</small>' : n==='Event setup' ? '<small>MANAGEMENT</small>' : ''}
          <button type="button" aria-label="${n}" data-a="nav:${n}" ${n===page ? 'class="active" aria-current="page"' : ''}>
            ${ic(i)}<span class="full-label">${n}</span><span class="compact-label">${short}</span>
          </button>`).join('')}
      </nav>
      <div class="staff">
        <div class="avatar">${(r.admin?'A':'C') + (r.slot%2+1)}</div>
        <div><strong>${who[r.slot]}</strong><div class="meta">ID ${staffIds[r.slot]}</div></div>
        ${btn('logout','Sign out','exit','link')}
      </div>
    </aside>
    <main>
      <header class="line">
        <div class="event"><span class="cal">${ic('cal')}</span>
          <div><b>${esc(data.name)}</b><div class="meta">${dateLabel(data.date)} · ${esc(data.venue)}</div></div>
        </div>
        <div class="actions">
          <span class="pill ${data.open?'green':''}">Check-in ${data.open?'open':'closed'}</span>
          ${r.attendance ? btn('qr','Show QR','qr','primary') : ''}
        </div>
      </header>
      <section>
        ${siteNotice()}
        <div class="line heading"><h1>${page}</h1><div class="actions">
          ${r.admin && ['Attendance','Orders'].includes(page) ? btn('excel','Excel','download','lime') : ''}
          ${btn('read','Refresh','refresh','refresh')}
        </div></div>
        <div id="content"></div>
        <div class="line metadata"><span>${time}</span><span>CasualQR ${esc(data.version)}</span></div>
      </section>
    </main>
  </div>`;
  ({'Attendance':attendance,'Orders':orders,'Event setup':settings,'Food menu':menu,'Team access':team})[page]();
}

const count = (rows,kind) => rows.filter(r=>r[3]===kind).length;
function attendance() {
  const rows = data.rows, reg = count(rows,'Participant'), guests = count(rows,'Guest'), held = count(rows,'Unlisted');
  const present = count(rows.filter(r=>r[4]==='Present'),'Participant');
  const pct = reg ? Math.round(present*100/reg) : 0;
  // An open form without an imported list counts responses, not arrivals against a roster.
  const openForm = data.walkin && !reg;
  const latest = rows.reduce((a,r)=>r[5]>a?r[5]:a,'');
  const cards = openForm ? [
    ['Responses',present+guests,'tick','dark','People who filled the form'],
    ['Food orders',data.totals?data.totals.count:'—','meal','purple',data.totals?'People who picked food':'Shown with Orders access'],
    ['Latest response',latest?timeShort(latest):'—','clock','mint',latest?latest.slice(0,10):'Nobody yet'],
    ['Unlisted',held,'alert','red',held?'Needs review':'All clear']
  ] : [
    ['Checked in',present,'tick','dark',`<div class="track"><i style="width:${pct}%"></i></div>`],
    ['Participants',reg,'people','purple',(reg-present)+' waiting'],
    ['Guests',guests,'plus','mint',data.walkin?'Open form and approved':'Approved by admin'],
    ['Unlisted',held,'alert','red',held?'Needs review':'All clear']
  ];
  const tabs = [['All',rows.length],['Participants',reg],['Guests',guests],['Unlisted',held]];
  $('content').innerHTML = `<div class="stats">
    ${cards.map(([label,val,i,c,desc],ix)=>`
      <article class="${c}">
        <div class="line">${label}<span class="sym">${ic(i)}</span></div>
        <div class="number">${val}${ix||openForm?'':'<span> / '+reg+'</span><b>'+pct+'%</b>'}</div>
        <div class="desc">${desc}</div>
      </article>`).join('')}
  </div>
  <div class="panel roster">
    <div class="line top"><div><h2>${openForm?'Responses':'Attendee list'}</h2>
      <p class="meta">${openForm?`Total responses · <b>${present+guests}</b>`:
        `Confirmed headcount · <b>${present+guests}</b> (${present} registered + ${guests} guests)`}</p></div>
      ${data.rights.admin ? btn('import','Import list','upload') : ''}
    </div>
    <div class="line tools">
      <div class="tabs">${tabs.map(([n,v])=>btn('tab:'+n,n+' <b>'+v+'</b>','',
        (n===tab?'selected ':'')+(n==='Unlisted'?'redtab':''))).join('')}</div>
      <div class="actions">
        <div class="search">${ic('search')}<input id="search" type="search" aria-label="Search attendees"
          placeholder="Name or phone" value="${esc(search)}"></div>
        <select id="status" aria-label="Filter by status">
          ${['','Present','Waiting','Review','Flagged'].map(t=>`<option value="${t}" ${statusFilter===t?'selected':''}>${t||'All statuses'}</option>`).join('')}
        </select>
      </div>
    </div>
    <div id="records"></div>
  </div>`;
  records();
}

// An admin can remove a walk-in or guest, and anyone from the imported list who has checked in.
const removable = r => r[3]!=='Participant' || !!r[4];

function records() {
  const all = data.rows.filter(r=> (tab==='All'||r[3]===tab.replace(/s$/,'')) &&
    (!statusFilter||(statusFilter==='Flagged'?r[12]==='1':statusFilter===(r[4]||'Waiting'))) &&
    [r[1],r[6],r[2],r[11]||''].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  ).sort((a,b)=>b[5].localeCompare(a[5]));
  if(offset>=all.length) offset=0;
  // Ticks stay through a refresh. Anyone who has left the list drops out of the selection.
  for(const id of [...picked]) if(!data.rows.some(r=>r[0]===id&&removable(r))) picked.delete(id);
  const shown = all.slice(offset,offset+limit), admin = data.rights.admin;
  pageIds = shown.filter(removable).map(r=>r[0]);
  const lines = shown.map(r=>{
    const [id,n,reg,k,s,t,phone] = r;
    const flag = k==='Unlisted', marked = r[12]==='1', initials=n.split(' ').map(x=>x[0]).slice(0,2).join('');
    const shade = (parseInt(id,10)||n.length)%5;
    return `<tr class="${flag?'flag':''}${marked?' marked':''}">
      <td>${admin?`<input type="checkbox" class="pick" data-pick="${esc(id)}" aria-label="Select ${esc(n)}" ${picked.has(id)?'checked':''} ${removable(r)?'':'disabled'}>`:''}<button type="button" class="person" data-a="detail:${esc(id)}"><span class="avatar shade${shade}">${esc(initials.toUpperCase())}</span>${esc(n)}${marked?'<span class="flagged" title="Flagged">'+ic('flag')+'</span>':''}</button></td>
      <td>${esc(phone||reg||'—')}</td><td>${esc(k)}</td>
      <td><span class="pill ${flag?'danger':s?'green':''}">${flag?'Review':s?ic('tick')+'Present':'Waiting'}</span></td>
      <td>${esc(t?timeShort(t):'—')}</td>
      <td><span class="row-actions"><button type="button" class="icon flagbtn${marked?' on':''}" data-a="mark:${esc(id)}" aria-label="${marked?'Remove flag from':'Flag'} ${esc(n)}" aria-pressed="${marked}">${ic('flag')}</button>${flag&&admin ? btn('approve:'+id,'Make guest','','small') : btn('detail:'+id,'Details','','link')}</span></td>
    </tr>`;
  }).join('');
  const pageAll = pageIds.length>0 && pageIds.every(id=>picked.has(id));
  const picks = admin && data.rows.length ? `<div class="line picks">
    <label class="check"><input type="checkbox" id="pickPage" ${pageAll?'checked':''} ${pageIds.length?'':'disabled'}>Select this page</label>
    <div class="actions"><span>${picked.size} selected</span>
      <button type="button" class="small" data-a="removepicked" ${picked.size?'':'disabled'}>${ic('x')}Remove selected</button></div>
  </div>` : '';
  const empty = data.rows.length ? 'No attendees match these filters.' :
    data.walkin ? (data.open ? 'No responses yet. Share the attendee link from Show QR.' : 'No responses yet. Open check-in in Event setup, then share the link.') :
    (data.rights.admin ? 'Import the approved guest list to get started.' : 'The guest list is empty.');
  $('records').innerHTML = `${picks}<div class="scroll"><table>
    <thead><tr>${['Name','Phone','List','Status','Check-in','Action'].map(t=>'<th>'+t+'</th>').join('')}</tr></thead>
    <tbody>${lines}</tbody>
  </table></div>
  ${lines ? '' : '<p class="empty">'+empty+'</p>'}
  <footer class="line">
    <span>${lines ? (offset+1)+'–'+Math.min(offset+limit,all.length)+' of ' : ''}${all.length} people</span>
    <div class="actions">
      <button data-a="prev" ${!offset?'disabled':''}>Previous</button>
      <button data-a="next" ${offset+limit>=all.length?'disabled':''}>Next</button>
    </div>
  </footer>`;
}

function timeShort(t) {
  const h=+t.slice(11,13);
  return (h%12||12)+t.slice(13,16)+(h>=12?' pm':' am');
}

function details(id) {
  const r=data.rows.find(x=>String(x[0])===id);
  const list=[['List',r[3]],['Phone',r[6]||r[2]||'Unavailable'],['Check-in',r[5]||'Waiting']];
  if(r[10]) list.push(['Review',r[10]]);
  if(data.rights.admin && r[11]) list.push(['Email',r[11]]);
  if(data.rights.orders && data.rights.details) data.menu.forEach((_,i)=>list.push([itemLabel(data,i),r[7+i]||'Skipped']));
  if(r[12]==='1') list.push(['Flag','Flagged']);
  dialog(r[1],`<div class="stack">
    ${list.map(([k,v])=>`<div class="line"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}
    ${r[3]==='Unlisted' && data.rights.admin ?
      '<p>Confirm their identity at the door. Approval moves them to Guests and adds their selections to Orders.</p>' +
      btn('yes:'+id,'Approve as guest','tick','primary') : ''}
    ${btn('mark:'+id,r[12]==='1'?'Remove flag':'Flag this person','flag')}
    ${data.rights.admin && removable(r) ? btn('removeone:'+id,'Remove this person','x','small') : ''}
  </div>`);
}

// Removing is final in the dashboard, so the admin sees who is about to go first.
function removeConfirm() {
  const people = data.rows.filter(r=>picked.has(r[0]));
  if(!people.length) return notice('Tick the people to remove first.',true);
  if(people.length>50) return notice('Remove up to 50 people at a time.',true);
  const roster = people.filter(r=>r[3]==='Participant').length;
  dialog('Remove '+people.length+(people.length===1?' person':' people'),`<div class="stack">
    <ul class="name-list">${people.slice(0,8).map(r=>`<li class="line"><b>${esc(r[1])}</b><span>${esc(r[6]||r[2]||'')}</span></li>`).join('')}</ul>
    ${people.length>8?'<p>And '+(people.length-8)+' more.</p>':''}
    <p>Their answers leave the list and the order totals. Each phone number can then submit again.${roster?' People from the imported list stay on it and go back to waiting.':''} This cannot be undone here.</p>
    ${btn('yesremove','Remove '+people.length,'x','primary')}
    ${btn('close','Keep them')}
  </div>`);
}

// The quantity to order for one option: the counted responses plus any change made by staff.
const orderChange = (d,i,k) => d.adjust?.[i]?.[k] || 0;
const orderFinal = (d,i,k) => Math.max(0, d.totals.items[i][k] + orderChange(d,i,k));

function orders() {
  const t = data.totals, canList = data.rights.details && data.orderNames, canAdjust = data.rights.adjust === true;
  const selections = t.items.flat().reduce((a,b)=>a+b,0);
  const groupTotal = i => data.menu[i].reduce((sum,_,k)=>sum+orderFinal(data,i,k),0);
  const toOrder = data.menu.reduce((sum,_,i)=>sum+groupTotal(i),0);
  const changed = data.menu.some((group,i)=>group.some((_,k)=>orderChange(data,i,k)!==0));
  const printed = new Date(data.generatedAt).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  $('content').innerHTML = `<div class="line intro">
    <p><b>${t.count} confirmed orders</b> · ${selections} selections · ${t.hold} ${t.hold===1?"order":"orders"} on hold${changed?` · <b>${toOrder} to order</b> after changes`:''}</p>
    <div class="actions">${btn('ordercsv','Export totals','download')}${btn('print','Print or save PDF','download')}</div>
  </div>
  ${canList ? '<p>Tap a choice to see who ordered it.</p>' : ''}
  ${canAdjust ? '<p>Use − and + to change the quantity to order, for example for spare cups. The saved responses stay as they are.</p>' : ''}
  <div class="groups n${data.menu.length}">
    ${data.menu.map((group,i)=>{
      const total = groupTotal(i);
      return `<div class="panel stack order-group">
        <div class="line"><h2>${esc(itemLabel(data,i))}</h2><strong>${total}</strong></div>
        ${group.map((choice,k)=>{
          const counted = t.items[i][k], change = orderChange(data,i,k), qty = orderFinal(data,i,k), held = t.heldItems[i][k];
          const content = `<span class="line"><span>${esc(choice)}</span>${canAdjust?'':'<b>'+qty+'</b>'}</span>
            <span class="track"><i style="width:${qty*100/(total||1)}%"></i></span>
            ${change?'<span class="adjust-note">Counted '+counted+' · changed by '+(change>0?'+':'')+change+'</span>':''}
            ${held?'<span class="hold-note">'+held+' on hold, excluded</span>':''}`;
          const row = canList ? btn('names:'+i+'-'+k,content,'','choice-row') : '<div class="choice-row">'+content+'</div>';
          return canAdjust ? `<div class="adjust-row">${row}
            <div class="stepper" role="group" aria-label="Quantity of ${esc(choice)}">
              <button type="button" class="step" data-a="adj:${i}-${k}-down" aria-label="One less" ${qty<=0?'disabled':''}>−</button>
              <b class="qty">${qty}</b>
              <button type="button" class="step" data-a="adj:${i}-${k}-up" aria-label="One more">+</button>
            </div></div>` : row;
        }).join('')}
      </div>`;
    }).join('')}
  </div>
  <p>Only confirmed selections count. Refresh before ordering. Export totals gives the café quantities without personal details.</p>
  <div class="print-sheet">
    <h1>${esc(data.name)}</h1>
    <p>${dateLabel(data.date)} · ${esc(data.venue)}</p>
    <p><b>Final quantities to order</b> · ${esc(printed)} Dhaka</p>
    ${data.menu.map((group,i)=>`<h2>${esc(itemLabel(data,i))}</h2>
      ${group.map((choice,k)=>`<div class="print-row"><span>${esc(choice)}</span><b>${orderFinal(data,i,k)}</b></div>`).join('')}
      <div class="print-row total"><span>Total</span><b>${groupTotal(i)}</b></div>`).join('')}
    <p>${t.count} ${t.count===1?'person':'people'} ordered.${changed?' Quantities include changes made by staff.':''}${t.hold?' '+t.hold+' on hold, not included.':''}</p>
  </div>`;
}

// The phone's print screen can save the sheet as a PDF. Only the final quantities are printed.
function printOrders() {
  if (typeof window.print !== 'function') return notice('Printing is unavailable in this browser. Use Export totals instead.',true);
  // The class limits the print layout to this button. It is removed once the print screen closes.
  document.body.classList.add('print-orders');
  window.addEventListener('afterprint',()=>document.body.classList.remove('print-orders'),{once:true});
  window.print();
}

function orderDetails(code) {
  if(!data.rights.details || !data.orderNames) return;
  const [i,k] = code.split('-').map(Number);
  const people = data.orderNames[i][k];
  dialog(data.menu[i][k], `<p>${esc(itemLabel(data,i))} · ${people.length} confirmed</p>
    ${!people.length ? '<p>Nobody has selected this option yet.</p>' : `
      <ul class="name-list">${people.map(person=>`
        <li class="line"><b>${esc(person.name)}</b><span>${esc(person.kind)} #${esc(person.id)}</span></li>
      `).join('')}</ul>`}`);
}

function eventInputs(d) {
  return input('name','Event name',d.name) + input('date','Date',d.date,'date') + input('venue','Venue',d.venue,'text',100) +
    `<label class="check"><input type="checkbox" name="walkin" ${d.walkin?'checked':''}>Open form · anyone with the link can respond. No approved list needed.</label>` +
    `<label>Custom short link · optional<input name="shortUrl" maxlength="80" type="text" value="${esc(d.shortUrl||'')}" placeholder="tinyurl.com/name" autocapitalize="off" autocomplete="off" spellcheck="false"></label>`;
}

function settings() {
  $('content').innerHTML = `<div class="two">
    <form id="event" class="panel stack"><h2>Event details</h2>
      <fieldset class="stack" ${data.open?'disabled':''}>${eventInputs(data)}</fieldset>
      ${data.open ? '<p>Close check-in to edit the event details.</p>' : '<button class="primary">Save event</button>'}
    </form>
    <div class="panel stack">
      <h2>At the door</h2>
      <p>${data.walkin ? 'Open form. Save the event date and check the food menu, then open check-in and share the link. Everyone who submits is counted at once. An approved list is optional.' :
        'Save the event date, import the approved registration list and check the food menu before opening.'}</p>
      ${btn('import','Import Excel or CSV','upload')}
      ${btn('nav:Food menu','Review food menu','menu')}
      <p>The roster and menu lock after the first submission.</p>
      ${btn('toggle',data.open?'Close check-in':'Open check-in','qr','primary')}
    </div>
    <div class="panel stack">
      <h2>Event reports</h2>
      <p>${practiceSite ? 'Download the latest practice attendance and food orders in Excel.' : 'Download the latest Excel snapshot or connect a private Google Sheet with a read-only token. Both include names and phone numbers.'}</p>
      ${btn('excel','Download Excel','download')}
      ${practiceSite ? '' : btn('report','Connect Google Sheets','shield')}
    </div>
    <div class="panel stack">
      <h2>Next event</h2>
      <p>A new event keeps staff permissions, archives this roster and replaces the QR and any report connection. Download your Excel report first.</p>
      ${data.open?'<p>Close check-in before starting a new event.</p>':btn('new','Start new event','cal')}
    </div>
  </div>`;
}

function menu() {
  const started = data.rows.some(r=>r[4]), locked = data.open || started;
  // One to three questions. Each textarea holds one option per line.
  $('content').innerHTML = `<p>${started?'The first submission locked the menu to preserve existing orders.':data.open?'Close check-in before editing the menu.':'Write one option per line, two to eight per item. Each person picks one option per item or skips it. Leave Item 2 or Item 3 empty if you do not need it. A name such as Main dish or Coffee 1 is optional and appears on the form and in the reports. The menu locks after the first submission.'}</p>
    <form id="menu"><div class="groups">
      ${[0,1,2].map(i=>`<div class="panel stack">
        <h2>Item ${i+1}${i?' · optional':''}</h2>
        <label>Name · optional<input name="t${i}" maxlength="30" type="text" value="${esc(data.labels?.[i]||'')}" placeholder="Item ${i+1}" ${locked?'disabled':''}></label>
        <label>Options, one per line<textarea name="m${i}" rows="8" maxlength="400" ${locked?'disabled':''} ${i?'':'required'}>${esc((data.menu[i]||[]).join('\n'))}</textarea></label>
        <label class="check"><input type="checkbox" name="s${i}" ${data.skipFirst?.[i]?'checked':''} ${locked?'disabled':''}>Show Skip as the first choice</label>
        <label class="check"><input type="checkbox" name="r${i}" ${data.required?.[i]?'checked':''} ${locked?'disabled':''}>Everyone must choose · no Skip</label>
      </div>`).join('')}
    </div>
    ${locked?'':'<button class="primary save">Save menu</button>'}</form>`;
}
// Questions without options are dropped. Names are sent only when at least one was typed,
// and a used question left without a name keeps its Item number.
function menuFromForm(v) {
  const used=[0,1,2].map(i=>({options:String(v['m'+i]||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),name:String(v['t'+i]||'').trim(),first:v['s'+i]==='on',must:v['r'+i]==='on'}))
    .filter(g=>g.options.length);
  const result={menu:used.map(g=>g.options)};
  if(used.some(g=>g.name))result.labels=used.map((g,k)=>g.name||'Item '+(k+1));
  // A must-choose question has no Skip, so its Skip-first tick is ignored.
  if(used.some(g=>g.first&&!g.must))result.skipFirst=used.map(g=>g.first&&!g.must);
  if(used.some(g=>g.must))result.required=used.map(g=>g.must);
  return result;
}

function team() {
  const labels = {attendance:'Attendance and QR with masked phones', orders:'Order counts and totals export', details:'Names for each order',
    adjust:'Change final order quantities with − and +'};
  $('content').innerHTML = `<p>Both admins have full access. Select what each co-admin can see. Clear all permissions to disable an account. Saving signs both co-admins out.</p>
  <form id="access"><div class="two">
    ${data.access.map((a,i)=>`<div class="panel stack">
      <h2>Co-admin ${i+1} · ${staffIds[i+2]}</h2>
      ${Object.entries(labels).map(([key,label])=>`
        <label class="check">
          <input type="checkbox" name="${key+i}" ${a[key]?'checked':''} ${['details','adjust'].includes(key)&&!a.orders?'disabled':''}>${label}
        </label>`).join('')}
    </div>`).join('')}
  </div><button class="primary save">Save permissions</button></form>`;
}
