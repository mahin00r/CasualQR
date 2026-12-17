import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {crc32,deflateRawSync} from 'node:zlib';
import {DOMParser} from './xml-test-adapter.mjs';
const open=runInNewContext(readFileSync('src/xlsx-reader.js','utf8')+'\nopenRosterWorkbook',
  {DOMParser,Blob,DecompressionStream,TextDecoder});

// Tiny test fixture writer independent of the production exporter and reader.
function archive(files,compress=true){
  let offset=0;
  const local=[],directory=[];
  for(const [path,xml] of Object.entries(files)){
    const name=Buffer.from(path),data=Buffer.from(xml),packed=compress?deflateRawSync(data):data;
    const h=Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(compress?8:0,8);
    h.writeUInt32LE(crc32(data),14);h.writeUInt32LE(packed.length,18);
    h.writeUInt32LE(data.length,22);h.writeUInt16LE(name.length,26);
    const c=Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);h.copy(c,6,4,30);c.writeUInt32LE(offset,42);
    local.push(h,name,packed);directory.push(c,name);
    offset+=h.length+name.length+packed.length;
  }
  const cd=Buffer.concat(directory),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(directory.length/2,8);end.writeUInt16LE(directory.length/2,10);
  end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,cd,end]);
}
const sheet='xl/worksheets/sheet2.xml';
function parts(){
  return {
    'xl/workbook.xml':'<workbook xmlns:r="urn:relationships"><sheets><sheet name="Settings" state="hidden" r:id="r1"/><sheet name="People &amp; guests" r:id="r2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="r1" Type="urn:demo/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="urn:demo/worksheet" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    'xl/sharedStrings.xml':'<sst><si><t>Full name</t></si><si><r><t>আদিল </t></r><r><t>হাসান</t></r><rPh><t>Pronunciation only</t></rPh></si></sst>',
    [sheet]:`<worksheet><sheetData>
      <row r="3"><c r="A3" t="s"><v>0</v></c><c r="C3" t="inlineStr"><is><r><t>Mobile</t></r><r><t> number</t></r></is></c></row>
      <row r="4"><c r="A4" t="s"><v>1</v></c><c r="C4"><v>8.801700000048E+12</v></c></row>
      <row r="5"><c r="A5" t="str"><f>CONCAT(A1,B1)</f><v>A &amp; B</v></c><c r="B5"><f>SUM(1,2)</f></c><c r="C5" t="inlineStr"><is><t>01700000002</t></is></c></row>
      <row r="1048576"><c r="XFD1048576" s="1"/></row>
    </sheetData></worksheet>`
  };
}
for (const compress of [true,false])test('Read '+(compress?'deflated':'stored')+' Excel XML, sparse cells, Bangla, scientific phones and cached formula results',async()=>{
  const sheets=await open(archive(parts(),compress));
  assert.equal(sheets.length,1);assert.equal(sheets[0].name,'People & guests');
  const rows=await sheets[0].read();
  assert.deepEqual(Array.from(rows,r=>Array.from(r)),[
    ['','',''],['','',''],['Full name','','Mobile number'],['আদিল হাসান','','8801700000048'],['A & B','','01700000002']]);
});
test('Reject malformed files, disallowed declarations and out-of-bounds row positions',async()=>{
  await assert.rejects(open(Buffer.alloc(3000001)),/3 MB/);
  await assert.rejects(open(Buffer.alloc(90)),/xlsx/);
  for(const bad of [
    '<worksheet><sheetData></worksheet>',
    '<!DOCTYPE worksheet><worksheet><sheetData/></worksheet>',
    '<worksheet><sheetData><row r="9000"><c><v>42</v></c></row></sheetData></worksheet>',
    '<worksheet><sheetData><row><c t="s"><v>99</v></c></row></sheetData></worksheet>'
  ]){
    const [tab]=await open(archive({...parts(),[sheet]:bad}));
    await assert.rejects(tab.read());
  }
});
test('Reject corrupt ZIP entries, external relationships and oversized decompressed XML',async()=>{
  const zip=archive(parts(),false);
  zip[zip.indexOf('<worksheet>')+2]^=1;
  const [tab]=await open(zip);
  await assert.rejects(tab.read(),/damaged/);
  const input=parts(),rels='xl/_rels/workbook.xml.rels';
  input[rels]=input[rels].replace('Id="r2"','Id="r2" TargetMode="External"');
  await assert.rejects(open(archive(input)),/visible/);
  const [oversized]=await open(archive({...parts(),[sheet]:' '.repeat(6000001)}));
  await assert.rejects(oversized.read(),/too complex/);
});
