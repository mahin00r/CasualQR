// Classic browser script. openRosterWorkbook(Uint8Array) returns visible sheets as
// {name, read: async () => string[][]}. Matrix indices follow the original sheet
// coordinates. Formula cells only supply saved results. No links or code run.
// Scope: small, unencrypted .xlsx (ZIP32, stored/deflated, UTF-8 XML). This reads
// values, not display styles. Text phones preserve their leading zero. Numeric
// phones are normalized later, when the organizer chooses the phone column.
async function openRosterWorkbook(bytes) {
  const requireValid = (ok, message = 'Invalid Excel workbook. Save a fresh .xlsx file and try again.') => {
    if (!ok) throw Error(message);
  };
  requireValid(bytes?.BYTES_PER_ELEMENT === 1 && bytes.length >= 22);
  requireValid(bytes.length <= 3000000, 'Choose an Excel workbook up to 3 MB.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  const decode = input => new TextDecoder('utf-8', {fatal:true}).decode(input);
  const tooLarge = 'This workbook is too complex for a phone. Save only your attendee table in a new .xlsx file.';

  // Check the central directory before opening selected XML parts. Reject ZIP64,
  // split archives, encrypted files, conflicting member names and unsafe paths.
  let end = bytes.length - 22;
  const floor = Math.max(0, end - 65535);
  while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  requireValid(end >= floor, 'Choose an unencrypted .xlsx file. Convert older .xls files to .xlsx first.');
  const count = u16(end + 10);
  let cursor = u32(end + 16);
  requireValid(!u32(end + 4) && u16(end + 8) === count && cursor + u32(end + 12) === end);
  requireValid(count > 0 && count <= 1024, tooLarge);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    const at = cursor;
    requireValid(at + 46 <= end && u32(at) === 0x02014b50 && !u16(at + 34));
    const length = u16(at + 28);
    cursor += 46 + length + u16(at + 30) + u16(at + 32);
    requireValid(cursor <= end && length > 0 && length <= 512);
    const path = decode(bytes.subarray(at + 46, at + 46 + length));
    requireValid(!files.has(path) && !path.startsWith('/') && !path.includes('\\') && !path.split('/').includes('..'));
    requireValid(!(u16(at + 8) & 1), 'Remove the password from a copy of this workbook first.');
    files.set(path, {offset:u32(at + 42), mode:u16(at + 10), packed:u32(at + 20),
      size:u32(at + 24), crc:u32(at + 16)});
  }
  requireValid(cursor === end);
  requireValid(!files.has('xl/vbaProject.bin'), 'Use a macro-free .xlsx workbook.');
  const crcTable = Array.from({length:256}, (_, v) => {
    for (let k=0;k<8;k++) v = (v >>> 1) ^ ((v & 1) ? 0xedb88320 : 0);
    return v;
  });
  async function extract(path, max) {
    const entry = files.get(path);
    requireValid(entry, 'Excel is missing a required worksheet or table. Save the workbook again.');
    const {offset, mode, packed, size, crc} = entry;
    requireValid(size <= max, tooLarge);
    requireValid(offset + 30 <= u32(end + 16) && u32(offset) === 0x04034b50 &&
      !(u16(offset + 6) & 1) && u16(offset + 8) === mode && (mode === 0 || mode === 8));
    const nameEnd = offset + 30 + u16(offset + 26);
    const start = nameEnd + u16(offset + 28);
    requireValid(start + packed <= u32(end + 16) && decode(bytes.subarray(offset + 30, nameEnd)) === path);
    const raw = bytes.subarray(start, start + packed);
    let content = raw;
    if (mode === 8) {
      let stream;
      try { stream = new DecompressionStream('deflate-raw'); }
      catch { throw Error('Update your browser for Excel import or save the roster as CSV.'); }
      const reader = new Blob([raw]).stream().pipeThrough(stream).getReader();
      content = new Uint8Array(size);
      let position = 0;
      try {
        for (;;) {
          const {done, value} = await reader.read();
          if (done) break;
          requireValid(position + value.length <= size, tooLarge);
          content.set(value, position);
          position += value.length;
        }
      } finally { await reader.cancel().catch(()=>{}); }
      requireValid(position === size);
    }
    requireValid(content.length === size);
    let check = -1;
    for (const value of content) check = crcTable[(check ^ value) & 255] ^ (check >>> 8);
    requireValid((~check >>> 0) === crc, 'The Excel file is damaged. Upload a fresh copy.');
    return decode(content);
  }

  const children = (parent, tag) => Array.from(parent?.children || []).filter(e => e.localName === tag);
  const child = (parent, tag) => children(parent, tag)[0];
  async function xml(path, rootName, max = 6000000) {
    const text = await extract(path, max);
    requireValid(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text), 'Unsupported XML declarations in the workbook.');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    requireValid(doc.documentElement?.localName === rootName && !doc.getElementsByTagName('parsererror').length);
    return doc.documentElement;
  }
  // Targets resolve only to parts inside this workbook. Never make a request.
  const parts = new Map();
  let stringsPath = 'xl/sharedStrings.xml';
  const rels = await xml('xl/_rels/workbook.xml.rels', 'Relationships', 400000);
  for (const r of children(rels, 'Relationship')) {
    if (r.getAttribute('TargetMode') === 'External') continue;
    const type = r.getAttribute('Type')?.split('/').pop();
    if (type !== 'worksheet' && type !== 'sharedStrings') continue;
    const raw = r.getAttribute('Target') || '';
    const path = raw.startsWith('/') ? raw.slice(1) : 'xl/' + raw.replace(/^\.\//, '');
    requireValid(path.startsWith('xl/') && !path.split('/').includes('..') && !path.includes(':'));
    if (type === 'sharedStrings') stringsPath = path;
    else parts.set(r.getAttribute('Id'), path);
  }
  const unescapeText = text => text.replace(/_x([0-9a-f]{4})_/gi, (_, n) => String.fromCharCode(parseInt(n,16)));
  const rich = node => unescapeText(Array.from(node?.children || []).map(el => {
    if (el.localName === 't') return el.textContent;
    if (el.localName === 'r') return child(el,'t')?.textContent || '';
    return ''; // Ignore pronunciation guides and formatting hints.
  }).join(''));
  let shared;
  async function readShared() {
    const doc = await xml(stringsPath, 'sst', 4000000);
    const list = children(doc, 'si');
    requireValid(list.length <= 80000, tooLarge);
    return list.map(rich);
  }
  function value(cell, strings) {
    const type = cell.getAttribute('t') || 'n';
    if (type === 'inlineStr') return rich(child(cell, 'is'));
    const raw = child(cell, 'v')?.textContent ?? '';
    if (!raw || type === 'e') return '';
    if (type === 's') {
      const index = Number(raw);
      requireValid(/^\d+$/.test(raw) && typeof strings[index] === 'string');
      return strings[index];
    }
    if (type === 'str') return unescapeText(raw);
    if (type === 'b') return raw === '1' ? 'TRUE' : 'FALSE';
    if (type === 'n' && /[eE.]/.test(raw) && Number.isSafeInteger(Number(raw))) return String(Number(raw));
    return raw;
  }
  async function readSheet(path) {
    const sheet = await xml(path, 'worksheet');
    const body = child(sheet, 'sheetData');
    requireValid(body, 'Missing sheet data.');
    if (!shared) shared = files.has(stringsPath) ? readShared() : Promise.resolve([]);
    const strings = await shared;
    const filled = [];
    let lastRow = 0, height = 0, width = 0, textLength = 0;
    for (const row of children(body, 'row')) {
      const line = Number(row.getAttribute('r') || lastRow + 1);
      requireValid(Number.isSafeInteger(line) && line > lastRow && line <= 1048576);
      lastRow = line;
      let column = 0;
      for (const cell of children(row, 'c')) {
        const ref = cell.getAttribute('r');
        if (ref) {
          const match = /^([A-Z]{1,3})([0-9]+)$/.exec(ref);
          requireValid(match && Number(match[2]) === line);
          let index = 0;
          for (const letter of match[1]) index = index * 26 + letter.charCodeAt(0) - 64;
          requireValid(index > column);
          column = index;
        } else column++;
        const str = value(cell, strings);
        if (str === '') continue;
        height = line;
        width = Math.max(width,column);
        textLength += str.length;
        requireValid(height <= 5000 && width <= 256 && height * width <= 250000 && textLength <= 6000000, tooLarge);
        filled.push([line-1,column-1,str]);
      }
    }
    const matrix = Array.from({length:height}, () => Array(width).fill(''));
    for (const [y,x,v] of filled) matrix[y][x] = v;
    return matrix;
  }
  const book = await xml('xl/workbook.xml', 'workbook', 400000);
  const sheets = [];
  for (const sheet of children(child(book,'sheets'), 'sheet')) {
    const state = sheet.getAttribute('state');
    if (state && state !== 'visible') continue;
    const id = Array.from(sheet.attributes).find(a => a.localName === 'id')?.value;
    const path = parts.get(id);
    if (!path) continue; // Chartsheets and other non-tabular parts.
    const name = sheet.getAttribute('name');
    requireValid(name && !sheets.some(s => s.name === name));
    sheets.push({name, read: () => readSheet(path)});
  }
  requireValid(sheets.length, 'This workbook has no visible worksheets. Unhide the roster in Excel and save again.');
  return sheets;
}
