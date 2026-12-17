// Excel and CSV both pass through this local, reviewable mapping step.
// Only the approved names, phones and explicitly selected fields are submitted.
const labelKey = s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
const sourceValue = s=>String(s??'').trim();
const approvalKey = s=>sourceValue(s).normalize('NFKC').toLowerCase();
function guessRosterMap(row) {
  const keys=Array.from(row,labelKey);
  const find=(...options)=>options.map(k=>keys.indexOf(labelKey(k))).find(i=>i>=0)??-1;
  const full=find('fullname','name','participantname','nameoftheparticipant','attendeename','guestname','studentname','yourname','ফুলনেম','নাম','পুরো নাম');
  return {
    name:full>=0?full:find('firstname','givenname'),
    last:full>=0?-1:find('lastname','surname','familyname'),
    phone:find('registrationphone','phonenumber','mobile','mobilenumber','phone','contactnumber','contactno','mobilephone','mobilephonewithcountrycode','whatsappnumber','whatsapp','mobileno','phonewithcountrycode','phoneno','guestphone','guestphonenumber','ফোন নম্বর','মোবাইল নম্বর'),
    status:find('approvalstatus','registrationstatus','gueststatus','rsvpstatus','status','approval','approved','অনুমোদন')
  };
}
function suggestedHeader(matrix) {
  let best=0,score=-1;
  matrix.slice(0,100).forEach((row,i)=>{
    const map=guessRosterMap(row);
    const n=(map.name>=0?8:0)+(map.phone>=0?4:0)+(map.status>=0?3:0)+(row.filter(sourceValue).length>1?1:0);
    if(n>score){best=i;score=n}
  });
  return best;
}
function columnCode(index) {
  let code='';
  for(let x=index+1;x>0;x=Math.floor((x-1)/26))code=String.fromCharCode(65+(x-1)%26)+code;
  return code;
}
function rosterPreview(matrix,sheet,header,map,keep=[],allowed=['approved','going']){
  const fields=[map.name,map.last,map.phone,map.status].filter(k=>k>=0);
  need_(map.name>=0,'Choose a name column to continue.');
  need_(new Set(fields).size===fields.length,'Select a different column for each field.');
  const indices=[...new Set([...fields,...keep])].sort((a,b)=>a-b);
  need_(indices.length<=12,'Keep up to 12 columns including the matched fields.');
  const columns=indices.map(i=>sourceValue(matrix[header][i])||'Column '+columnCode(i));
  need_(columns.every(v=>v.length<=100),'Use headers of up to 100 characters.');
  const source={sheet,columns,rows:[]};
  const list=[],errors=[],warnings=[],seen=new Map(),names=new Map();
  const valid=new Set(allowed.map(approvalKey));
  let skipped=0,blank=0,phones=0;
  for(let i=header+1;i<matrix.length;i++){
    const row=matrix[i]||[],num=i+1;
    if(!row.some(sourceValue)){blank++;continue}
    if(map.status>=0&&!valid.has(approvalKey(row[map.status]))){skipped++;continue}
    try {
      const rawName=[row[map.name],map.last>=0?row[map.last]:''].map(sourceValue).filter(Boolean).join(' ');
      need_(rawName,'Missing name.');
      const name=clean_(rawName,90);
      const rawPhone=map.phone>=0?sourceValue(row[map.phone]):'';
      const phone=rawPhone?phone_(rawPhone):'';
      if(phone){
        need_(!seen.has(phone),'Duplicate mobile number from row '+seen.get(phone)+'.');
        seen.set(phone,num);phones++;
      }
      const key=name.toLowerCase();
      if(!names.has(key))names.set(key,[]);
      names.get(key).push([num,phone]);
      const original=indices.map(k=>k===map.phone?phone:sourceValue(row[k]));
      need_(original.every(x=>x.length<=256),'A selected value exceeds 256 characters. Exclude that column or shorten the value.');
      list.push({name,phone});source.rows.push([num,...original]);
    }catch(e){errors.push('Row '+num+' · '+e.message)}
  }
  names.forEach(group=>{
    if(group.length>1&&group.some(([,p])=>!p))warnings.push('Same name on rows '+group.map(a=>a[0]).join(', ')+'. Without an exact phone match, check-in goes to review.');
  });
  if(!list.length&&!errors.length)errors.push('No approved records found. Check the header and status selection.');
  if(list.length>300)errors.push('Choose a list with at most 300 approved people.');
  if(list.length>phones)warnings.push((list.length-phones)+' without a registered phone. Verify tickets at the door.');
  if(new TextEncoder().encode(JSON.stringify({list,source})).length>150000)errors.push('Too much selected data. Remove extra columns.');
  return {list,source,skipped,phones,errors,warnings,blank};
}

let importState=null;
function clearImport(){
  importState=null;
  modal.classList.remove('import-panel');
}
function selectedRoster(){
  if(!importState?.ready)return null;
  const planned=planFromControls();
  if(planned.errors.length)throw Error(planned.errors[0]);
  return {list:planned.list,source:planned.source};
}
function importer(){
  if(data.rows.some(r=>r[4]) || data.open){
    dialog('Import list','<p>'+(data.rows.some(r=>r[4])?
      'The first check-in locked this list. Download the current Excel report before starting a new event.':
      'Close check-in in Event setup before replacing this list.')+'</p>'+btn('close','Got it'));return
  }
  dialog('Import guest list',`<div class="stack">
    <p>Choose the registration file for <strong>${esc(data.name)}</strong>. The original stays on your device.</p>
    <label>Excel workbook or CSV · up to 3 MB
      <input type="file" id="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
    </label>
    <div id="mapList"></div>
    <div id="review" aria-live="polite"></div>
  </div>`);
  modal.classList.add('import-panel');
}
async function previewImport(file){
  importState=null;
  $('mapList').replaceChildren();$('review').replaceChildren();
  if(!file)return;
  const input=$('file');
  input.disabled=true;
  try {await readRegistrationFile(file)}
  finally {input.disabled=false;input.value=''}
}
async function readRegistrationFile(file){
  if(file.size>3000000)throw Error('Select an Excel or CSV file up to 3 MB.');
  if(!/\.(csv|xlsx)$/i.test(file.name))throw Error('Save a copy as an .xlsx or .csv first.');
  const excel=/\.xlsx$/i.test(file.name);
  const sheets=excel?await openRosterWorkbook(new Uint8Array(await file.arrayBuffer())):
    [{name:'CSV',read:async()=>csvMatrix(await file.text())}];
  need_(sheets.length,'No readable worksheets found.');
  importState={sheets,ready:false};
  let index=sheets.findIndex(s=>/^(registration|registrations|attendees|participants|guestlist|roster|updatedroster|attendance)$/i.test(labelKey(s.name)));
  if(index<0)index=0;
  $('mapList').innerHTML=`${excel?'<p>Hidden or filtered rows may be included. Check the approval filter and preview.</p>':''}<label>Worksheet<select id="mapSheet">${sheets.map((s,i)=>`<option value="${i}" ${index===i?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>
    <div id="headerChoices"></div><div id="mapFields"></div>`;
  await selectSheet();
}
async function selectSheet(){
  const state=importState;
  state.ready=false;
  $('headerChoices').replaceChildren();$('mapFields').replaceChildren();$('review').replaceChildren();
  const picker=$('mapSheet'),fileInput=$('file');
  const sheet=state.sheets[Number(picker.value)];
  const disabled=fileInput.disabled;
  let matrix;
  picker.disabled=fileInput.disabled=true;
  try {matrix=await sheet.read()}
  finally {picker.disabled=false;fileInput.disabled=disabled}
  need_(matrix.length>=2&&matrix.length<=5000&&matrix.every(r=>r.length<=256),'Choose a sheet with a header and data, up to 5,000 rows and 256 columns.');
  state.matrix=matrix;state.sheet=sheet.name;
  const guess=suggestedHeader(matrix);
  const options=matrix.map((r,i)=>i===matrix.length-1||!r.some(sourceValue)?'':
    `<option value="${i}" ${i===guess?'selected':''}>Row ${i+1} · ${esc(r.filter(sourceValue).slice(0,4).join(' / ').slice(0,75))}</option>`).join('');
  need_(options,'Choose a sheet with a header row.');
  $('headerChoices').innerHTML='<label>Header row<select id="mapHeader">'+options+'</select></label>';
  selectHeader();
}
function selectHeader(){
  const state=importState,header=Number($('mapHeader').value);
  state.header=header;
  const matrix=state.matrix;
  const width=Math.max(...matrix.slice(header).map(r=>r.length));
  state.labels=Array.from({length:width},(_,k)=>columnCode(k)+' · '+(sourceValue(matrix[header][k])||'Untitled'));
  const guessed=guessRosterMap(matrix[header]);
  const selector=(id,label,off)=>`<label>${label}<select id="col-${id}">
    <option value="-1">${off}</option>${state.labels.map((s,i)=>`<option value="${i}" ${i===guessed[id]?'selected':''}>${esc(s.slice(0,90))}</option>`).join('')}
    </select></label>`;
  $('mapFields').innerHTML=`<div class="roster-grid">
    ${selector('name','Name or first name *','Choose a column')}
    ${selector('last','Last name','Already included')}
    ${selector('phone','Registration mobile','No phone column')}
    ${selector('status','Approval status','List is already approved')}
  </div><div id="allowedChoices"></div><div id="keptFields"></div>`;
  selectStatuses();selectExtras();showPreview();
}
function currentMap(){
  return Object.fromEntries(['name','last','phone','status'].map(k=>[k,Number($('col-'+k).value)]));
}
function selectStatuses(){
  const state=importState,c=currentMap().status;
  if(c<0){
    $('allowedChoices').innerHTML='<p class="warning">No approval filter. Only use this option for an approved list.</p>';
    state.statuses=[];return
  }
  state.statuses=Array.from(new Set(state.matrix.slice(state.header+1).map(row=>approvalKey(row[c])).filter(Boolean)));
  $('allowedChoices').innerHTML=state.statuses.length>40?'<p class="warning">Too many distinct values. Check the status column.</p>':
    `<fieldset class="pick-columns"><legend>Include these statuses</legend>${state.statuses.map((value,i)=>`<label class="check"><input type="checkbox" name="allow" value="${i}" ${['going','approved'].includes(value)?'checked':''}>${esc(value)}</label>`).join('')||'<p>No status values found.</p>'}</fieldset>`;
}
function marked(name){
  return Array.from($('mapList').querySelectorAll('input[name="'+name+'"]:checked'),cb=>Number(cb.value));
}
function selectExtras(){
  const mapped=Object.values(currentMap());
  const keep=marked('extra');
  const extra=importState.labels.map((s,i)=>mapped.includes(i)?'':`<label class="check"><input type="checkbox" name="extra" value="${i}" ${keep.includes(i)?'checked':''}>${esc(s.slice(0,90))}</label>`).join('');
  $('keptFields').innerHTML=extra?`<details><summary>Keep extra columns in Excel</summary><p>Select only fields needed for this event. Up to 12 columns total.</p>${extra}</details>`:'';
}
function planFromControls(){
  const state=importState;
  return rosterPreview(state.matrix,state.sheet,state.header,currentMap(),marked('extra'),marked('allow').map(i=>state.statuses[i]));
}
function showPreview(){
  const state=importState;
  state.ready=false;
  const out=$('review');
  out.replaceChildren();
  try{
    const p=planFromControls();
    const messages=[...p.errors,...p.warnings];
    const count=p.list.length;
    out.innerHTML=`<div class="stack">
      <div class="import-summary"><strong>${count} to import</strong> · ${p.skipped} skipped · ${p.phones} phones</div>
      ${messages.length?'<div class="warning">'+messages.slice(0,6).map(esc).join('<br>')+(messages.length>6?'<br>And '+(messages.length-6)+' more.':'')+'</div>':''}
      ${count?`<details open><summary>Preview approved rows</summary>
        <div class="preview-rows">${p.list.map((r,i)=>`<div><span>Row ${p.source.rows[i][0]} · ${esc(r.name)}</span><span>${esc(r.phone||'No phone')}</span></div>`).join('')}</div></details>`:''}
      <p>Saved fields · ${p.source.columns.map(esc).join(', ')}. The new Excel report includes these values and the original row numbers.</p>
      ${p.errors.length?'<p>Correct the file or mapping before importing. Your current list has not changed.</p>':`<form id="import" class="stack">
        <label class="check"><input type="checkbox" required>I checked these ${count} approved people and agree to replace the current ${data.rows.length} entries.</label>
        <button class="primary">Import ${count} participants</button>
      </form>`}
    </div>`;
    state.ready=!p.errors.length;
  }catch(e){out.innerHTML='<p class="warning">'+esc(e.message)+'</p>'}
}
async function updateMapping(t){
  if(t.id==='mapSheet')return selectSheet();
  if(t.id==='mapHeader')return selectHeader();
  if(t.id==='col-status')selectStatuses();
  if(t.id.startsWith('col-'))selectExtras();
  showPreview();
}
