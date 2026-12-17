// Create a private .xlsx snapshot directly on the device, with no external services.
// Pass the complete server-authorized event view. Never pass a filtered UI page.
function eventWorkbook(data) {
  if (!Array.isArray(data.rows) || !Array.isArray(data.menu) || !data.totals)
    throw new Error("The full event report requires both attendance and order access.");

  const {rows, menu, totals} = data;
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const esc = s => String(s ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/_(?=x[0-9a-f]{4}_)/gi, '_x005F_')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  function col(i) {
    let code='';
    for(let x=i+1;x>0;x=Math.floor((x-1)/26))code=String.fromCharCode(65+(x-1)%26)+code;
    return code;
  }
  const ARGB = c => 'FF' + c;
  const navy = '183734', teal = '126A60', lime = 'D9F399';
  const fontDefs = [
    ['213C3A', 11], ['FFFFFF', 16, true], ['49665F', 10],
    ['FFFFFF', 11, true], [navy, 11, true], [teal, 12, true],
    ['A42435', 11, true], [navy, 20, true], ['A42435', 20, true]
  ];
  const fillDefs = [navy, 'EFF5F3', teal, lime, 'FFFFFF', 'F3F8F7', 'FFE1E3', 'E1F5ED'];
  const fonts = fontDefs.map(([c,size,b]) =>
    `<font>${b ? '<b/>' : ''}<sz val="${size}"/><color rgb="${ARGB(c)}"/><name val="Calibri"/></font>`
  ).join('');
  const fills = fillDefs.map(c =>
    `<fill><patternFill patternType="solid"><fgColor rgb="${ARGB(c)}"/><bgColor indexed="64"/></patternFill></fill>`
  ).join('');
  // Each tuple names a font, fill and horizontal alignment. Fills 0/1 are reserved.
  const style = {};
  const defs = [];
  function addStyle(key, font, fill, align = 'left') {
    style[key] = defs.length;
    defs.push(`<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center" wrapText="1"${align === 'left' ? ' indent="1"' : ''}/></xf>`);
  }
  addStyle('normal',0,0);
  addStyle('title',1,2);
  addStyle('info',2,3);
  addStyle('head',3,4);
  addStyle('label',4,5,'center');
  addStyle('body',0,6);
  addStyle('stripe',0,7);
  addStyle('held',6,8);
  addStyle('ok',5,9,'center');
  addStyle('value',7,9,'center');
  addStyle('warning',8,8,'center');
  addStyle('section',4,3);
  addStyle('tag',4,9);
  addStyle('mid',4,7,'center');
  addStyle('heldCount',6,8,'center');
  const styles = xml + `<styleSheet xmlns="${ns}">
    <fonts count="${fontDefs.length}">${fonts}</fonts>
    <fills count="${fillDefs.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills}</fills>
    <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="${defs.length}">${defs.join('')}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>`;

  // Only internally computed numbers become numeric cells. All external text
  // including phone numbers and formula-like names is literal, never a formula.
  function cell(addr, value, key) {
    const prefix = `<c r="${addr}" s="${style[key]}"`;
    if (Number.isFinite(value)) return prefix + ` t="n"><v>${value}</v></c>`;
    if (value === '' || value == null) return prefix + '/>';
    return prefix + ` t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
  }
  function sheet(widths, color, frozen = 0) {
    const last = col(widths.length-1);
    const body = [], merges = [];
    // Each element is [value, style name, optional span in columns].
    function row(values, height = 26) {
      const r = body.length + 1;
      let c = 0;
      const line = values.map(([v,key,span=1]) => {
        const address = col(c) + r;
        c += span;
        if (span > 1) merges.push(`<mergeCell ref="${address}:${col(c-1)}${r}"/>`);
        return cell(address,v,key);
      }).join('');
      body.push(`<row r="${r}" ht="${height}" customHeight="1">${line}</row>`);
    }
    function banner(v,key,height) { row([[v,key,widths.length]],height); }
    function finish() {
      const end = last + body.length;
      const pane = frozen ? `<pane ySplit="${frozen}" topLeftCell="A${frozen+1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${frozen+1}" sqref="A${frozen+1}"/>` : '';
      const cols = widths.map((w,i) => `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
      return xml + `<worksheet xmlns="${ns}">
        <sheetPr><tabColor rgb="${ARGB(color)}"/><pageSetUpPr fitToPage="1"/></sheetPr>
        <dimension ref="A1:${end}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0">${pane}</sheetView></sheetViews>
        <sheetFormatPr defaultRowHeight="20"/><cols>${cols}</cols>
        <sheetData>${body.join('')}</sheetData>
        ${frozen ? `<autoFilter ref="A${frozen}:${end}"/>` : ''}
        <mergeCells count="${merges.length}">${merges.join('')}</mergeCells>
        <pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
        <pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>
        </worksheet>`;
    }
    return {row,banner,finish};
  }
  const eventName = data.name || 'Community event';
  const subtitle = [eventName,data.date].filter(Boolean).join('   /   ');
  const stamp = String(data.generatedAt || new Date().toISOString());
  const participants = rows.filter(r => r[3] === 'Participant');
  const present = participants.filter(r => r[4] === 'Present').length;
  const guests = rows.filter(r => r[3] === 'Guest' && r[4] === 'Present').length;
  const unlisted = rows.filter(r => r[3] === 'Unlisted').length;
  const portions = totals.items.flat().reduce((a,b) => a + b, 0);
  // One column per food question the event uses. A menu has one to three.
  const groups = menu.length;
  const itemNames = menu.map((_,i) => String(data.labels?.[i] || 'Item ' + (i+1)));
  const openForm = data.walkin === true;
  const overview = sheet([18,18,18,18,18,18],navy);
  overview.banner('CasualQR    /    Event overview','title',38);
  overview.banner(subtitle,'section',36);
  overview.row([['Venue','tag'],[String(data.venue || ''),'body',5]],36);
  overview.row([['Event ID','tag'],[String(data.eventId ?? ''),'body',3],['Check-in','tag'],[data.open?'Open':'Closed','body']],36);
  overview.row([['Exported','tag'],[stamp,'body',3],['App version','tag'],[String(data.version ?? ''),'body']],32);
  function metrics(labels, values, warning) {
    overview.row(labels.map(label=>[label,'label',2]),28);
    overview.row(values.map((v,i)=>[v,warning === i && v > 0 ? 'warning':'value',2]),42);
  }
  overview.banner('Attendance    /    Only confirmed arrivals count toward the headcount.','head',28);
  metrics(['Registered participants','Participants present',openForm?'Open form responses':'Approved guests'],[participants.length,present,guests]);
  metrics(['Participants waiting','Confirmed headcount','Unlisted arrivals'],[participants.length-present,present+guests,unlisted],2);
  overview.banner(groups===1?'Food    /    An order is one selection from the food question.':
    'Food    /    An order can include one selection from each of the '+(groups===2?'two':'three')+' groups.','head',28);
  metrics(['People with orders','Confirmed selections','People on hold'],[totals.count,portions,totals.hold],2);
  overview.row([['Menu group','head',2],['Confirmed items','head',2],['Items on hold','head',2]],28);
  menu.forEach((_,i)=>{
    const count=totals.items[i].reduce((a,b)=>a+b,0);
    const held=rows.filter(r=>r[3]==='Unlisted'&&r[7+i]).length;
    overview.row([[itemNames[i],'tag',2],[count,'ok',2],[held,held?'heldCount':'mid',2]],26);
  });
  overview.banner('Filter Attendance to review names and check-in status. Use Order details to find everyone who chose a particular option.','info',38);
  overview.banner('Private snapshot. Share only confirmed quantities with the café. Export again after any changes in CasualQR.','section',38);

  function table(title, note, names, widths, color) {
    const t = sheet(widths,color,4);
    t.banner('CasualQR    /    ' + title,'title',35);
    t.banner(subtitle,'section',34);
    t.banner(note,'info',32);
    t.row(names.map(n=>[n,'head']),32);
    return t;
  }
  const attendance = table('Attendance',
    'Red rows need admin review. A blank choice means that the person skipped the item or has not checked in.',
    ['ID','Name','Registration phone','List','Attendance','Check-in (Dhaka)','Check-in phone',...itemNames,'Review','Email','Flag'],
    [12,32,24,19,19,26,22,...itemNames.map(()=>26),28,32,14],teal);
  rows.forEach((r,i)=>{
    // Core columns, the used food questions, the review reason and the optional email.
    const fields = [...r.slice(0,7),...r.slice(7,7+groups),r[10],r[11],r[12]==='1'?'Flagged':''].map(v=>String(v ?? ''));
    if (!fields[4]) fields[4]='Waiting';
    const indexStyle = r[3] === 'Unlisted' ? 'held' : i%2?'stripe':'body';
    const line = fields.map((v,k)=>[v, k===4 && v==='Present' && indexStyle!=='held' ? 'ok' : indexStyle]);
    const long = Math.max(fields[1].length/24, ...fields.slice(7).map(v=>v.length/19));
    attendance.row(line,Math.max(29,Math.ceil(long)*17+8));
  });
  const orders = table('Orders',
    'Order only the confirmed quantities. On-hold selections are excluded until an admin approves the guest.',
    ['Group','Choice','Participants','Guests','Confirmed','On hold','Changed by staff','Final to order'],
    [17,38,19,16,20,16,22,22],'629556');
  const details = table('Order details',
    'Each selection appears once, grouped by item and choice. Filter Order status to Confirmed when distributing food.',
    ['Group','Choice','Name','ID','List','Phone','Check-in (Dhaka)','Order status'],
    [17,30,32,12,18,21,26,20],'C99E46');
  let ordinal = 0;
  menu.forEach((group,i)=>group.forEach((choice,j)=>{
    if (!choice) return;
    const label = itemNames[i];
    const matches = rows.filter(r=>r[7+i] === choice);
    const good = matches.filter(r=>r[3] !== 'Unlisted' && r[4] === 'Present');
    const held = matches.filter(r=>r[3] === 'Unlisted');
    const guestCount = good.filter(r=>r[3] === 'Guest').length;
    const amount = totals.items[i][j];
    const change = Number.isInteger(data.adjust?.[i]?.[j]) ? data.adjust[i][j] : 0;
    const stripe = j%2?'stripe':'body';
    orders.row([[label,i%2?'section':'tag'],[String(choice),stripe],
      [good.length-guestCount,'mid'],[guestCount,'mid'],[amount,'ok'],
      [held.length,held.length?'heldCount':'mid'],
      // The quantity to order is the confirmed count plus any change staff made with minus and plus.
      [change,'mid'],[Math.max(0,amount+change),'ok']],choice.length>28?44:32);
    [...good,...held].forEach(r=>{
      const queued = r[3] === 'Unlisted';
      const key = queued?'held':ordinal++%2?'stripe':'body';
      const line = [label,choice,r[1],r[0],r[3],r[6]||r[2],r[5]].map(v=>[String(v??''),key]);
      line.push([queued?'On hold':'Confirmed',queued?'held':'ok']);
      details.row(line,Math.max(29,Math.ceil(Math.max(choice.length/22,String(r[1]).length/24))*17+8));
    });
  }));
  const names = ['Overview','Attendance','Orders','Order details'];
  const sheets = [overview,attendance,orders,details];
  // Map by stable attendee ID, never by name or current UI sort order.
  // Only fields explicitly previewed by the admin are retained.
  if(data.source){
    const {columns,rows:sourceRows,sheet:sourceName}=data.source;
    const fixed=['Source row',...columns,'CasualQR ID','Attendance','Check-in (Dhaka)','Check-in phone',...itemNames,'Order status'];
    const widths=[16,...columns.map((label,j)=>Math.min(40,Math.max(20,label.length+5,...sourceRows.map(r=>String(r[j+1]).length+3)))),16,19,27,23,...itemNames.map(()=>27),22];
    const updated=table('Updated roster',
      'Approved rows from '+sourceName+' with selected fields. See Attendance for walk-ins and reviews.',
      fixed,widths,'356D93');
    const byId=new Map(participants.map(r=>[String(r[0]),r]));
    sourceRows.forEach((v,i)=>{
      const match=byId.get(String(i+1));
      if(!match)throw Error('Source row could not be linked to the event. Refresh and retry.');
      const status=match[4]||'Waiting';
      const order=match[4]!=='Present'?'Waiting':match.slice(7,10).some(Boolean)?'Confirmed':'No order';
      const cells=[...v,match[0],status,match[5],match[6],...match.slice(7,7+groups),order];
      const height=Math.max(30,...cells.map((v,j)=>Math.ceil(String(v).length/(widths[j]*.76))*17+10));
      updated.row(cells.map((val,j)=>[val,(j===columns.length+2&&status==='Present')||(j===cells.length-1&&order==='Confirmed')?'ok':i%2?'stripe':'body']),height);
    });
    names.splice(1,0,'Updated roster');sheets.splice(1,0,updated);
  }
  const files = {};
  const types = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  files['[Content_Types].xml'] = xml + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${types}sheet.main+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="${types}styles+xml"/>
    ${names.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${types}worksheet+xml"/>`).join('')}</Types>`;
  function rels(parts) {
    return xml + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      parts.map(([type,path],i)=>`<Relationship Id="rId${i+1}" Type="${rel}/${type}" Target="${path}"/>`).join('') + '</Relationships>';
  }
  files['_rels/.rels'] = rels([['officeDocument','xl/workbook.xml']]);
  files['xl/workbook.xml'] = xml + `<workbook xmlns="${ns}" xmlns:r="${rel}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${names.map((n,i)=>`<sheet name="${n}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`;
  files['xl/_rels/workbook.xml.rels'] = rels([...names.map((_,i)=>['worksheet',`worksheets/sheet${i+1}.xml`]),['styles','styles.xml']]);
  files['xl/styles.xml'] = styles;
  sheets.forEach((s,i)=>{files[`xl/worksheets/sheet${i+1}.xml`] = s.finish();});

  // ZIP32, stored entries. All filenames are ASCII, contents are UTF-8 XML.
  const encoder = new TextEncoder();
  const crcTable = Uint32Array.from({length:256},(_,v)=>{
    for(let n=0;n<8;n++) v=(v>>>1)^((v&1)?0xEDB88320:0);
    return v;
  });
  const entries = Object.entries(files).map(([path,content])=>{
    const name=encoder.encode(path), bytes=encoder.encode(content);
    let crc=0xffffffff;
    for(const b of bytes) crc=(crc>>>8)^crcTable[(crc^b)&255];
    return {name,bytes,crc:(~crc)>>>0};
  });
  const size = entries.reduce((n,e)=>n+30+46+2*e.name.length+e.bytes.length,22);
  const archive = new Uint8Array(size), view = new DataView(archive.buffer);
  let pos=0;
  function u16(n){view.setUint16(pos,n,true);pos+=2;}
  function u32(n){view.setUint32(pos,n,true);pos+=4;}
  function put(bytes){archive.set(bytes,pos);pos+=bytes.length;}
  function header(e) {
    u16(20);u16(0);u16(0);u16(0);u16(33); // 1980-01-01, stable ZIP timestamp
    u32(e.crc);u32(e.bytes.length);u32(e.bytes.length);
    u16(e.name.length);u16(0);
  }
  for(const e of entries) {
    e.offset=pos;u32(0x04034b50);header(e);put(e.name);put(e.bytes);
  }
  const directory=pos;
  for(const e of entries) {
    u32(0x02014b50);u16(20);header(e);
    u16(0);u16(0);u16(0);u32(0);u32(e.offset);put(e.name);
  }
  const dirSize=pos-directory;
  u32(0x06054b50);u16(0);u16(0);u16(entries.length);u16(entries.length);
  u32(dirSize);u32(directory);u16(0);
  return archive;
}
